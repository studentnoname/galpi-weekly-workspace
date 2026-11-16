import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  type DocumentData,
  type DocumentSnapshot,
  type Firestore,
  type Transaction,
} from 'firebase/firestore';
import type { PlanInput, TaskInput, WorkspaceRepository } from '../application/ports';
import {
  AppError,
  COLOR_KEYS,
  ConflictError,
  requiredText,
  type Revision,
  type Task,
  type WeeklyItem,
  type Workspace,
} from '../domain/model';
import { stateOf } from '../domain/task-state';
export function fromDocument<T>(snapshot: DocumentSnapshot<DocumentData>): T {
  const data = snapshot.data()!;
  const decoded = Object.fromEntries(
    Object.entries(data).map(([key, value]) => [
      key,
      value && typeof value.toMillis === 'function' ? value.toMillis() : value,
    ]),
  );
  return { ...decoded, id: snapshot.id } as T;
}
export class FirestoreWorkspaceRepository implements WorkspaceRepository {
  constructor(
    private db: Firestore,
    private uid: string,
  ) {}
  private plans = () => collection(this.db, 'users', this.uid, 'weeklyItems');
  private tasks = () => collection(this.db, 'users', this.uid, 'tasks');
  private slot = (week: string, color: string) =>
    doc(this.db, 'users', this.uid, 'weeks', week, 'colors', color);
  watch(next: (data: Workspace) => void, error: (error: Error) => void) {
    let plans: WeeklyItem[] | null = null,
      tasks: Task[] | null = null;
    let planPending = true,
      taskPending = true;
    const emit = () => {
      if (plans === null || tasks === null) return;
      next({
        plans,
        tasks,
        pending: planPending || taskPending,
        savedAt:
          Math.max(0, ...plans.map((p) => p.updatedAt), ...tasks.map((t) => t.updatedAt)) || null,
      });
    };
    const stopPlans = onSnapshot(
      this.plans(),
      { includeMetadataChanges: true },
      (snapshot) => {
        plans = snapshot.docs.map((s) => fromDocument<WeeklyItem>(s));
        planPending = snapshot.metadata.hasPendingWrites || snapshot.metadata.fromCache;
        emit();
      },
      error,
    );
    const stopTasks = onSnapshot(
      this.tasks(),
      { includeMetadataChanges: true },
      (snapshot) => {
        tasks = snapshot.docs.map((s) => fromDocument<Task>(s));
        taskPending = snapshot.metadata.hasPendingWrites || snapshot.metadata.fromCache;
        emit();
      },
      error,
    );
    return () => {
      stopPlans();
      stopTasks();
    };
  }
  async addPlan(input: PlanInput) {
    const title = requiredText(input.title, 120),
      solution = requiredText(input.solution);
    const ref = doc(this.plans());
    await runTransaction(this.db, async (tx) => {
      const slots = await Promise.all(
        COLOR_KEYS.map((color) => tx.get(this.slot(input.weekStart, color))),
      );
      const available = COLOR_KEYS.filter((_, i) => !slots[i].exists());
      if (!available.length)
        throw new AppError(
          '이번 주의 6색을 모두 사용했어요. 계획을 보관하면 새로 추가할 수 있어요.',
        );
      const colorKey = input.colorKey ?? available[Math.floor(Math.random() * available.length)];
      if (!available.includes(colorKey)) throw new AppError('이번 주에 이미 사용 중인 색이에요.');
      tx.set(ref, {
        weekStart: input.weekStart,
        title,
        solution,
        colorKey,
        revision: 0,
        archivedAt: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.set(this.slot(input.weekStart, colorKey), { itemId: ref.id });
    });
  }
  async editPlan(plan: WeeklyItem, input: Pick<PlanInput, 'title' | 'solution' | 'colorKey'>) {
    const title = requiredText(input.title, 120),
      solution = requiredText(input.solution);
    await runTransaction(this.db, async (tx) => {
      const ref = doc(this.plans(), plan.id),
        snapshot = await tx.get(ref);
      if (!snapshot.exists()) throw new AppError('계획을 찾을 수 없어요.');
      const latest = fromDocument<WeeklyItem>(snapshot);
      if (latest.revision !== plan.revision) throw new ConflictError(latest);
      if (latest.archivedAt !== null) throw new AppError('보관한 항목은 수정할 수 없어요');
      const colorKey = input.colorKey ?? latest.colorKey;
      if (colorKey !== latest.colorKey) {
        const target = await tx.get(this.slot(latest.weekStart, colorKey));
        if (target.exists()) throw new AppError('이번 주에 이미 사용 중인 색이에요.');
        tx.delete(this.slot(latest.weekStart, latest.colorKey));
        tx.set(this.slot(latest.weekStart, colorKey), { itemId: plan.id });
      }
      tx.update(ref, {
        title,
        solution,
        colorKey,
        revision: latest.revision + 1,
        updatedAt: serverTimestamp(),
      });
    });
  }
  async archivePlan(plan: WeeklyItem) {
    await runTransaction(this.db, async (tx) => {
      const ref = doc(this.plans(), plan.id),
        snapshot = await tx.get(ref);
      if (!snapshot.exists()) throw new AppError('계획을 찾을 수 없어요.');
      const latest = fromDocument<WeeklyItem>(snapshot);
      if (latest.revision !== plan.revision) throw new ConflictError(latest);
      if (latest.archivedAt !== null) throw new AppError('이미 보관한 계획이에요.');
      tx.update(ref, {
        archivedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        revision: latest.revision + 1,
      });
      tx.delete(this.slot(latest.weekStart, latest.colorKey));
    });
  }
  async addTask(input: TaskInput) {
    const text = requiredText(input.text),
      ref = doc(this.tasks());
    await runTransaction(this.db, async (tx) => {
      let title: string | null = null;
      if (input.weeklyItemId) {
        const plan = await tx.get(doc(this.plans(), input.weeklyItemId));
        if (!plan.exists() || plan.data().archivedAt !== null)
          throw new AppError('연결할 계획이 보관되었어요. 다른 계획을 선택해 주세요.');
        if (plan.data().weekStart > input.date || input.date > addSixDays(plan.data().weekStart))
          throw new AppError('이번 주의 계획을 선택해 주세요.');
        title = plan.data().title;
      }
      tx.set(ref, {
        date: input.date,
        weeklyItemId: input.weeklyItemId,
        weeklyTitleSnapshot: title,
        text,
        status: 'pending',
        revision: 0,
        historyCount: 0,
        completedAt: null,
        archivedAt: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  }
  private async mutate(task: Task, operation: (tx: Transaction, current: Task) => void) {
    stateOf(task).assertEditable();
    await runTransaction(this.db, async (tx) => {
      const snapshot = await tx.get(doc(this.tasks(), task.id));
      if (!snapshot.exists()) throw new AppError('작업을 찾을 수 없어요.');
      const latest = fromDocument<Task>(snapshot);
      if (latest.revision !== task.revision) throw new ConflictError(latest);
      stateOf(latest).assertEditable();
      operation(tx, latest);
    });
  }
  async editTask(task: Task, value: string) {
    const text = requiredText(value);
    await this.mutate(task, (tx, current) => {
      if (current.text === text) return;
      tx.set(doc(this.tasks(), task.id, 'revisions', String(current.revision)), {
        text: current.text,
        previousRevision: current.revision,
        replacedAt: serverTimestamp(),
      });
      tx.update(doc(this.tasks(), task.id), {
        text,
        revision: current.revision + 1,
        historyCount: current.historyCount + 1,
        updatedAt: serverTimestamp(),
      });
    });
  }
  async toggleTask(task: Task) {
    await this.mutate(task, (tx, current) => {
      const status = stateOf(current).toggle();
      tx.update(doc(this.tasks(), task.id), {
        status,
        completedAt: status === 'completed' ? serverTimestamp() : null,
        revision: current.revision + 1,
        updatedAt: serverTimestamp(),
      });
    });
  }
  async archiveTask(task: Task) {
    await this.mutate(task, (tx, current) =>
      tx.update(doc(this.tasks(), task.id), {
        archivedAt: serverTimestamp(),
        revision: current.revision + 1,
        updatedAt: serverTimestamp(),
      }),
    );
  }
  async revisions(taskId: string) {
    const snapshot = await getDocs(collection(this.tasks(), taskId, 'revisions'));
    return snapshot.docs
      .map((s) => fromDocument<Revision>(s))
      .sort((a, b) => b.previousRevision - a.previousRevision);
  }
}
function addSixDays(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 6);
  return d.toISOString().slice(0, 10);
}

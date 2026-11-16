import type { PlanInput, TaskInput, WorkspaceRepository } from '../application/ports';
import {
  AppError,
  COLOR_KEYS,
  ConflictError,
  EMPTY_WORKSPACE,
  requiredText,
  type Revision,
  type Task,
  type WeeklyItem,
  type Workspace,
} from '../domain/model';
import { stateOf } from '../domain/task-state';
/** Unit-test replacement. Production always uses Firestore. */
export class MemoryRepository implements WorkspaceRepository {
  data: Workspace = structuredClone(EMPTY_WORKSPACE);
  private history = new Map<string, Revision[]>();
  private listeners = new Set<(data: Workspace) => void>();
  watch(next: (data: Workspace) => void) {
    this.listeners.add(next);
    next(structuredClone(this.data));
    return () => {
      this.listeners.delete(next);
    };
  }
  private emit() {
    this.data.savedAt = Date.now();
    this.listeners.forEach((fn) => fn(structuredClone(this.data)));
  }
  async addPlan(input: PlanInput) {
    const available = COLOR_KEYS.filter(
      (key) =>
        !this.data.plans.some(
          (p) => p.weekStart === input.weekStart && p.archivedAt === null && p.colorKey === key,
        ),
    );
    if (!available.length || (input.colorKey && !available.includes(input.colorKey)))
      throw new AppError('사용할 수 있는 색이 없어요');
    const now = Date.now();
    this.data.plans.push({
      id: crypto.randomUUID(),
      ...input,
      title: requiredText(input.title, 120),
      solution: requiredText(input.solution),
      colorKey: input.colorKey ?? available[0],
      revision: 0,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    this.emit();
  }
  private plan(plan: WeeklyItem) {
    const current = this.data.plans.find((p) => p.id === plan.id)!;
    if (current.revision !== plan.revision) throw new ConflictError(structuredClone(current));
    if (current.archivedAt !== null) throw new AppError('보관한 항목은 수정할 수 없어요');
    return current;
  }
  async editPlan(plan: WeeklyItem, input: Pick<PlanInput, 'title' | 'solution' | 'colorKey'>) {
    const current = this.plan(plan),
      colorKey = input.colorKey ?? current.colorKey;
    if (
      this.data.plans.some(
        (p) =>
          p.id !== current.id &&
          p.weekStart === current.weekStart &&
          p.archivedAt === null &&
          p.colorKey === colorKey,
      )
    )
      throw new AppError('이미 사용 중인 색이에요');
    Object.assign(current, input, {
      title: requiredText(input.title, 120),
      solution: requiredText(input.solution),
      colorKey,
      revision: current.revision + 1,
      updatedAt: Date.now(),
    });
    this.emit();
  }
  async archivePlan(plan: WeeklyItem) {
    const current = this.plan(plan);
    current.archivedAt = Date.now();
    current.revision++;
    this.emit();
  }
  async addTask(input: TaskInput) {
    const plan = this.data.plans.find((p) => p.id === input.weeklyItemId);
    if (input.weeklyItemId && (!plan || plan.archivedAt !== null))
      throw new AppError('계획을 연결할 수 없어요');
    const now = Date.now();
    this.data.tasks.push({
      id: crypto.randomUUID(),
      ...input,
      text: requiredText(input.text),
      weeklyTitleSnapshot: plan?.title ?? null,
      status: 'pending',
      revision: 0,
      historyCount: 0,
      completedAt: null,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    this.emit();
  }
  private task(task: Task) {
    const current = this.data.tasks.find((t) => t.id === task.id)!;
    if (current.revision !== task.revision) throw new ConflictError(structuredClone(current));
    stateOf(current).assertEditable();
    return current;
  }
  async editTask(task: Task, value: string) {
    const current = this.task(task),
      text = requiredText(value);
    if (current.text === text) return;
    const history = this.history.get(task.id) ?? [];
    history.push({
      id: String(current.revision),
      previousRevision: current.revision,
      text: current.text,
      replacedAt: Date.now(),
    });
    this.history.set(task.id, history);
    current.text = text;
    current.revision++;
    current.historyCount++;
    current.updatedAt = Date.now();
    this.emit();
  }
  async toggleTask(task: Task) {
    const current = this.task(task);
    current.status = stateOf(current).toggle();
    current.completedAt = current.status === 'completed' ? Date.now() : null;
    current.revision++;
    current.updatedAt = Date.now();
    this.emit();
  }
  async archiveTask(task: Task) {
    const current = this.task(task);
    current.archivedAt = Date.now();
    current.revision++;
    current.updatedAt = Date.now();
    this.emit();
  }
  async revisions(id: string) {
    return structuredClone([...(this.history.get(id) ?? [])].reverse());
  }
}

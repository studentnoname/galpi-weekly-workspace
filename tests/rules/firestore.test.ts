import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
  Timestamp,
  type Firestore,
} from 'firebase/firestore';
import { FirestoreWorkspaceRepository } from '../../src/infrastructure/firestore-repository';
import type { Task, WeeklyItem } from '../../src/domain/model';
import { fromDocument } from '../../src/infrastructure/firestore-repository';
let env: RulesTestEnvironment;
const user = 'owner-a',
  other = 'owner-b';
const dbFor = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const taskRef = (db: Firestore, id = 't1') => doc(db, 'users', user, 'tasks', id);
const taskData = () => ({
  date: '2026-11-16',
  weeklyItemId: null,
  weeklyTitleSnapshot: null,
  text: '처음 내용',
  status: 'pending',
  revision: 0,
  historyCount: 0,
  completedAt: null,
  archivedAt: null,
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
});
async function createTask(db: Firestore) {
  await setDoc(taskRef(db), taskData());
  return fromDocument<Task>(await getDoc(taskRef(db)));
}
async function plans(db: Firestore) {
  const repo = new FirestoreWorkspaceRepository(db, user);
  await repo.addPlan({
    weekStart: '2026-11-16',
    title: '계획',
    solution: '해결 방법',
    colorKey: 'orange',
  });
  let result: WeeklyItem[] = [];
  await new Promise<void>((resolve, reject) => {
    let stop: () => void = () => {};
    stop = repo.watch((data) => {
      if (!data.pending) {
        result = data.plans;
        stop();
        resolve();
      }
    }, reject);
  });
  return { repo, plan: result[0] };
}
beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-weekly-workspace',
    firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync('firestore.rules', 'utf8') },
  });
});
beforeEach(async () => {
  await env.clearFirestore();
});
afterAll(async () => {
  await env?.cleanup();
});
describe('owner boundary and schema validation', () => {
  it('allows owner creation and read', async () => {
    const db = dbFor(user);
    await assertSucceeds(setDoc(taskRef(db), taskData()));
    await assertSucceeds(getDoc(taskRef(db)));
  });
  it('allows multiline content while rejecting whitespace-only newlines', async () => {
    const db = dbFor(user);
    await assertSucceeds(setDoc(taskRef(db), { ...taskData(), text: '첫 줄\n다음 줄' }));
    await assertFails(setDoc(taskRef(db, 'blank'), { ...taskData(), text: ' \n\t ' }));
  });
  it('rejects unauthenticated and other-account reads and writes', async () => {
    const db = dbFor(user);
    await createTask(db);
    for (const denied of [
      env.unauthenticatedContext().firestore() as unknown as Firestore,
      dbFor(other),
    ]) {
      await assertFails(getDoc(taskRef(denied)));
      await assertFails(setDoc(taskRef(denied, 'forbidden'), taskData()));
      await assertFails(updateDoc(taskRef(denied), { text: '공격' }));
    }
    expect((await getDoc(taskRef(db))).data()!.text).toBe('처음 내용');
  });
  it.each([
    { text: '' },
    { text: '   ' },
    { status: 'invalid' },
    { revision: 2 },
    { historyCount: 1 },
    { extra: 'field' },
    { weeklyItemId: 'missing', weeklyTitleSnapshot: '없는 계획' },
    { completedAt: Timestamp.now() },
    { createdAt: Timestamp.fromMillis(0) },
    { date: 'not-a-date' },
  ])('rejects invalid create fields %j', async (extra) => {
    const db = dbFor(user);
    await assertFails(setDoc(taskRef(db), { ...taskData(), ...extra }));
  });
  it('rejects physical deletion', async () => {
    const db = dbFor(user);
    await createTask(db);
    await assertFails(deleteDoc(taskRef(db)));
  });
});
describe('atomic immutable task history and completion', () => {
  it('rejects content edit without paired history', async () => {
    const db = dbFor(user);
    await createTask(db);
    await assertFails(
      updateDoc(taskRef(db), {
        text: '수정',
        revision: 1,
        historyCount: 1,
        updatedAt: serverTimestamp(),
      }),
    );
  });
  it('rejects standalone and forged history', async () => {
    const db = dbFor(user);
    await createTask(db);
    const revision = doc(taskRef(db), 'revisions', '0');
    await assertFails(
      setDoc(revision, { text: '처음 내용', previousRevision: 0, replacedAt: serverTimestamp() }),
    );
    const batch = writeBatch(db);
    batch.update(taskRef(db), {
      text: '수정',
      revision: 1,
      historyCount: 1,
      updatedAt: serverTimestamp(),
    });
    batch.set(revision, {
      text: '조작한 이전 내용',
      previousRevision: 0,
      replacedAt: serverTimestamp(),
    });
    await assertFails(batch.commit());
  });
  it('allows atomic edit, keeps completion, and rejects edits/deletion of history', async () => {
    const db = dbFor(user),
      repo = new FirestoreWorkspaceRepository(db, user);
    let task = await createTask(db);
    await repo.toggleTask(task);
    task = fromDocument<Task>(await getDoc(taskRef(db)));
    const completedAt = task.completedAt;
    await repo.editTask(task, '수정 1');
    task = fromDocument<Task>(await getDoc(taskRef(db)));
    await repo.editTask(task, '수정 2');
    const final = fromDocument<Task>(await getDoc(taskRef(db)));
    expect(final).toMatchObject({
      text: '수정 2',
      status: 'completed',
      completedAt,
      historyCount: 2,
    });
    const history = await repo.revisions(task.id);
    expect(history.map((h) => h.text)).toEqual(['수정 1', '처음 내용']);
    const ref = doc(taskRef(db), 'revisions', history[0].id);
    await assertFails(updateDoc(ref, { text: '변조' }));
    await assertFails(deleteDoc(ref));
    await assertFails(
      getDoc(doc(dbFor(other), 'users', user, 'tasks', 't1', 'revisions', history[0].id)),
    );
  });
  it('rejects simultaneous content/completion changes', async () => {
    const db = dbFor(user);
    await createTask(db);
    const b = writeBatch(db);
    b.update(taskRef(db), {
      text: '수정',
      status: 'completed',
      completedAt: serverTimestamp(),
      revision: 1,
      historyCount: 1,
      updatedAt: serverTimestamp(),
    });
    b.set(doc(taskRef(db), 'revisions', '0'), {
      text: '처음 내용',
      previousRevision: 0,
      replacedAt: serverTimestamp(),
    });
    await assertFails(b.commit());
  });
  it('blocks stale revision overwrite and archived edits', async () => {
    const db = dbFor(user),
      repo = new FirestoreWorkspaceRepository(db, user);
    const stale = await createTask(db);
    await repo.editTask(stale, '최신 내용');
    await expect(repo.editTask(stale, '이전 기기의 입력')).rejects.toMatchObject({
      code: 'conflict',
    });
    let current = fromDocument<Task>(await getDoc(taskRef(db)));
    await repo.archiveTask(current);
    current = fromDocument<Task>(await getDoc(taskRef(db)));
    await expect(repo.toggleTask(current)).rejects.toMatchObject({ code: 'archived' });
    await assertFails(
      updateDoc(taskRef(db), {
        status: 'completed',
        completedAt: serverTimestamp(),
        revision: current.revision + 1,
        updatedAt: serverTimestamp(),
      }),
    );
    expect(await repo.revisions(current.id)).toHaveLength(1);
  });
  it('rejects altering immutable connection or date while toggling', async () => {
    const db = dbFor(user);
    await createTask(db);
    await assertFails(
      updateDoc(taskRef(db), {
        date: '2026-11-17',
        status: 'completed',
        completedAt: serverTimestamp(),
        revision: 1,
        updatedAt: serverTimestamp(),
      }),
    );
  });
});
describe('weekly color registry and archive integrity', () => {
  it('creates and changes a plan without task history', async () => {
    const db = dbFor(user),
      { repo, plan } = await plans(db);
    await repo.editPlan(plan, { title: '제목 수정', solution: '방법 수정', colorKey: 'teal' });
    expect((await getDoc(doc(db, 'users', user, 'weeklyItems', plan.id))).data()!.solution).toBe(
      '방법 수정',
    );
    expect(
      (await getDoc(doc(db, 'users', user, 'weeks', '2026-11-16', 'colors', 'orange'))).exists(),
    ).toBe(false);
  });
  it('rejects plan creation without a registry claim', async () => {
    const db = dbFor(user);
    await assertFails(
      setDoc(doc(db, 'users', user, 'weeklyItems', 'forged'), {
        weekStart: '2026-11-16',
        title: '계획',
        solution: '방법',
        colorKey: 'orange',
        revision: 0,
        archivedAt: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  });
  it('allows only one concurrent claim for a color', async () => {
    const db = dbFor(user),
      repo = new FirestoreWorkspaceRepository(db, user);
    const results = await Promise.allSettled([
      repo.addPlan({
        weekStart: '2026-11-16',
        title: '기기 A',
        solution: '방법',
        colorKey: 'orange',
      }),
      repo.addPlan({
        weekStart: '2026-11-16',
        title: '기기 B',
        solution: '방법',
        colorKey: 'orange',
      }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
  });
  it('preserves linked work on plan archive and frees its color', async () => {
    const db = dbFor(user),
      { repo, plan } = await plans(db);
    await repo.addTask({ date: '2026-11-16', weeklyItemId: plan.id, text: '연결 작업' });
    await repo.archivePlan(plan);
    await repo.addPlan({
      weekStart: '2026-11-16',
      title: '새 계획',
      solution: '방법',
      colorKey: 'orange',
    });
    await expect(
      repo.addTask({ date: '2026-11-16', weeklyItemId: plan.id, text: '보관 계획 연결 시도' }),
    ).rejects.toThrow();
    await assertFails(
      updateDoc(doc(db, 'users', user, 'weeklyItems', plan.id), {
        title: '수정 시도',
        revision: 2,
        updatedAt: serverTimestamp(),
      }),
    );
    const result = await new Promise<Task[]>((resolve, reject) => {
      let stop = () => {};
      stop = repo.watch((data) => {
        if (!data.pending) {
          stop();
          resolve(data.tasks);
        }
      }, reject);
    });
    expect(result[0].weeklyItemId).toBe(plan.id);
  });
  it('rejects deleting a live color claim and foreign registry access', async () => {
    const db = dbFor(user);
    await plans(db);
    await assertFails(deleteDoc(doc(db, 'users', user, 'weeks', '2026-11-16', 'colors', 'orange')));
    await assertFails(
      getDoc(doc(dbFor(other), 'users', user, 'weeks', '2026-11-16', 'colors', 'orange')),
    );
  });
});

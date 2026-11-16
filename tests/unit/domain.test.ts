import { describe, expect, it } from 'vitest';
import {
  addDays,
  elapsedDays,
  PastWorkRange,
  todayKST,
  WeeklyRange,
  weekStart,
} from '../../src/domain/dates';
import { canCollapse, ConflictError, requiredText } from '../../src/domain/model';
import { stateOf } from '../../src/domain/task-state';
import { MemoryRepository } from '../../src/infrastructure/memory-repository';
import { LoggingRepository } from '../../src/infrastructure/logging-repository';
import {
  AddPlanCommand,
  AddTaskCommand,
  ArchiveTaskCommand,
  CommandExecutor,
  EditTaskCommand,
  ToggleTaskCommand,
} from '../../src/application/commands';
import { DailyWorkspaceFacade } from '../../src/application/workspace-facade';
describe('Korean calendar date rules', () => {
  it('changes date at Korean midnight', () => {
    expect(todayKST(new Date('2026-11-15T14:59:59Z'))).toBe('2026-11-15');
    expect(todayKST(new Date('2026-11-15T15:00:00Z'))).toBe('2026-11-16');
  });
  it.each([
    ['2026-11-16', '2026-11-16'],
    ['2026-11-22', '2026-11-16'],
    ['2027-01-01', '2026-12-28'],
    ['2024-03-01', '2024-02-26'],
  ])('finds Monday for %s', (date, expected) => expect(weekStart(date)).toBe(expected));
  it('counts calendar dates across years and leap days', () => {
    expect(elapsedDays('2027-01-01', '2026-12-31')).toBe(1);
    expect(elapsedDays('2024-03-01', '2024-02-28')).toBe(2);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('uses replaceable weekly and past range strategies', () => {
    expect(new WeeklyRange().range('2027-01-01')).toEqual({
      start: '2026-12-28',
      end: '2027-01-03',
    });
    expect(new PastWorkRange().range('2027-01-01').end).toBe('2026-12-31');
  });
});
describe('text validation and v1.4 history folding', () => {
  it('rejects whitespace and trims valid content', () => {
    expect(() => requiredText(' \n ')).toThrow();
    expect(requiredText(' 오늘 작업 ')).toBe('오늘 작업');
  });
  it('rejects excess text', () => expect(() => requiredText('가'.repeat(121), 120)).toThrow());
  it('keeps 90 characters open and folds 91, including spaces', () => {
    expect(canCollapse('가'.repeat(90))).toBe(false);
    expect(canCollapse('가'.repeat(90) + ' ')).toBe(true);
    expect(canCollapse('😀'.repeat(90))).toBe(false);
    expect(canCollapse('😀'.repeat(91))).toBe(true);
  });
});
async function fixture() {
  const repo = new MemoryRepository();
  await repo.addTask({ date: '2026-11-16', text: '처음 작업', weeklyItemId: null });
  return repo;
}
const current = (repo: MemoryRepository) => structuredClone(repo.data.tasks[0]);
describe('task lifecycle and actual pattern collaboration', () => {
  it('executes create, toggle and edit through Command with Repository and State', async () => {
    const repo = new MemoryRepository(),
      executor = new CommandExecutor();
    await executor.run(
      new AddTaskCommand(repo, { date: '2026-11-16', text: '  작업  ', weeklyItemId: null }),
    );
    expect(current(repo).status).toBe('pending');
    const id = current(repo).id;
    await executor.run(new ToggleTaskCommand(repo, current(repo)));
    const completedAt = current(repo).completedAt;
    await executor.run(new EditTaskCommand(repo, current(repo), '수정 1'));
    await executor.run(new EditTaskCommand(repo, current(repo), '수정 2'));
    expect(repo.data.tasks).toHaveLength(1);
    expect(current(repo)).toMatchObject({
      id,
      text: '수정 2',
      status: 'completed',
      completedAt,
      historyCount: 2,
    });
    expect(await repo.revisions(id)).toMatchObject([{ text: '수정 1' }, { text: '작업' }]);
  });
  it('does not create history when saving unchanged content', async () => {
    const repo = await fixture();
    await repo.editTask(current(repo), '처음 작업');
    expect(await repo.revisions(current(repo).id)).toHaveLength(0);
  });
  it('detects stale revisions and preserves the newest content', async () => {
    const repo = await fixture(),
      stale = current(repo);
    await repo.editTask(current(repo), '다른 기기 수정');
    await expect(repo.editTask(stale, '내 입력')).rejects.toBeInstanceOf(ConflictError);
    expect(current(repo).text).toBe('다른 기기 수정');
    expect(await repo.revisions(stale.id)).toHaveLength(1);
  });
  it('unchecks only via checkbox operation and preserves content', async () => {
    const repo = await fixture();
    await repo.toggleTask(current(repo));
    await repo.toggleTask(current(repo));
    expect(current(repo)).toMatchObject({
      status: 'pending',
      completedAt: null,
      text: '처음 작업',
      historyCount: 0,
    });
  });
  it('rejects all changes to archived tasks and preserves history', async () => {
    const repo = await fixture();
    await repo.editTask(current(repo), '수정');
    await new ArchiveTaskCommand(repo, current(repo)).execute();
    expect(() => stateOf(current(repo)).toggle()).toThrow();
    await expect(repo.editTask(current(repo), '불가')).rejects.toThrow();
    expect(await repo.revisions(current(repo).id)).toHaveLength(1);
  });
  it('unsubscribes observers and stops receiving updates', async () => {
    const repo = await fixture(),
      seen: string[] = [];
    const stop = repo.watch((value) => seen.push(value.tasks[0].text));
    await repo.editTask(current(repo), '구독 중');
    stop();
    await repo.editTask(current(repo), '구독 해제 후');
    expect(seen).toEqual(['처음 작업', '구독 중']);
  });
  it('Decorator forwards success and errors without logging private content', async () => {
    const repo = await fixture(),
      events: unknown[] = [],
      wrapped = new LoggingRepository(repo, (e) => events.push(e));
    const stale = current(repo);
    await wrapped.editTask(stale, '비공개 내용');
    await expect(wrapped.editTask(stale, '기밀')).rejects.toBeInstanceOf(ConflictError);
    expect(events).toMatchObject([
      { operation: 'task.edit', result: 'success' },
      { operation: 'task.edit', result: 'failure' },
    ]);
    expect(JSON.stringify(events)).not.toContain('비공개');
    expect(JSON.stringify(events)).not.toContain('기밀');
  });
});
describe('weekly plans and workspace Facade', () => {
  it('enforces six unique active colors per week and reuses archived colors', async () => {
    const repo = new MemoryRepository();
    for (let i = 0; i < 6; i++)
      await new AddPlanCommand(repo, {
        weekStart: '2026-11-16',
        title: `계획 ${i}`,
        solution: '해결 방법',
      }).execute();
    expect(new Set(repo.data.plans.map((p) => p.colorKey)).size).toBe(6);
    await expect(
      repo.addPlan({ weekStart: '2026-11-16', title: '초과', solution: '내용' }),
    ).rejects.toThrow();
    const old = structuredClone(repo.data.plans[0]);
    await repo.archivePlan(old);
    await repo.addPlan({ weekStart: '2026-11-16', title: '재사용', solution: '내용' });
    expect(repo.data.plans.at(-1)!.colorKey).toBe(old.colorKey);
  });
  it('keeps linked tasks when their plan is archived', async () => {
    const repo = new MemoryRepository();
    await repo.addPlan({ weekStart: '2026-11-16', title: '계획', solution: '방법' });
    const plan = structuredClone(repo.data.plans[0]);
    await repo.addTask({ date: '2026-11-16', weeklyItemId: plan.id, text: '연결 작업' });
    await repo.archivePlan(plan);
    expect(current(repo).weeklyItemId).toBe(plan.id);
    expect(current(repo).archivedAt).toBeNull();
    await expect(
      repo.addTask({ date: '2026-11-16', weeklyItemId: plan.id, text: '새 작업' }),
    ).rejects.toThrow();
  });
  it('does not produce task history for weekly solution changes', async () => {
    const repo = new MemoryRepository();
    await repo.addPlan({ weekStart: '2026-11-16', title: '제목', solution: '이전 방법' });
    await repo.editPlan(structuredClone(repo.data.plans[0]), {
      title: '제목',
      solution: '최신 방법',
    });
    expect(repo.data.plans[0].solution).toBe('최신 방법');
    expect(repo.data.tasks).toHaveLength(0);
  });
  it('finds most recent nonarchived past work across weeks without copying', async () => {
    const repo = new MemoryRepository();
    await repo.addTask({ date: '2026-11-13', text: '과거', weeklyItemId: null });
    await repo.addTask({ date: '2026-11-15', text: '보관됨', weeklyItemId: null });
    await repo.archiveTask(structuredClone(repo.data.tasks[1]));
    const view = new DailyWorkspaceFacade().compose(repo.data, '2026-11-16', '2026-11-16');
    expect(view.previous).toMatchObject({ date: '2026-11-13', days: 3 });
    expect(view.todayTasks).toHaveLength(0);
    expect(view.initialPage).toBe('weekly');
  });
  it('opens today even when its only task is completed', async () => {
    const repo = await fixture();
    await repo.toggleTask(current(repo));
    expect(
      new DailyWorkspaceFacade().compose(repo.data, '2026-11-16', '2026-11-16').initialPage,
    ).toBe('today');
  });
});

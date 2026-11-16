import type { PlanInput, TaskInput, WorkspaceRepository } from '../application/ports';
import type { Task, WeeklyItem } from '../domain/model';
export type Diagnostic = (event: {
  operation: string;
  result: 'success' | 'failure';
  durationMs: number;
}) => void;
export class LoggingRepository implements WorkspaceRepository {
  constructor(
    private inner: WorkspaceRepository,
    private diagnostic: Diagnostic = (event) => console.info('[repository]', event),
  ) {}
  private async run<T>(operation: string, fn: () => Promise<T>): Promise<T> {
    const start = performance.now();
    try {
      const result = await fn();
      this.diagnostic({ operation, result: 'success', durationMs: performance.now() - start });
      return result;
    } catch (error) {
      this.diagnostic({ operation, result: 'failure', durationMs: performance.now() - start });
      throw error;
    }
  }
  watch: WorkspaceRepository['watch'] = (next, error) => this.inner.watch(next, error);
  addPlan(input: PlanInput) {
    return this.run('plan.add', () => this.inner.addPlan(input));
  }
  editPlan(plan: WeeklyItem, input: Pick<PlanInput, 'title' | 'solution' | 'colorKey'>) {
    return this.run('plan.edit', () => this.inner.editPlan(plan, input));
  }
  archivePlan(plan: WeeklyItem) {
    return this.run('plan.archive', () => this.inner.archivePlan(plan));
  }
  addTask(input: TaskInput) {
    return this.run('task.add', () => this.inner.addTask(input));
  }
  editTask(task: Task, text: string) {
    return this.run('task.edit', () => this.inner.editTask(task, text));
  }
  toggleTask(task: Task) {
    return this.run('task.toggle', () => this.inner.toggleTask(task));
  }
  archiveTask(task: Task) {
    return this.run('task.archive', () => this.inner.archiveTask(task));
  }
  revisions(id: string) {
    return this.run('task.history', () => this.inner.revisions(id));
  }
}

import { requiredText, type Task, type WeeklyItem } from '../domain/model';
import { stateOf } from '../domain/task-state';
import type { PlanInput, TaskInput, WorkspaceRepository } from './ports';
export interface Command {
  execute(): Promise<void>;
}
export class CommandExecutor {
  run(command: Command) {
    return command.execute();
  }
}
/**
 * Template Method: 모든 기능 명령의 실행 순서(상태 검사 → 입력 정리 → 저장)를 고정한다.
 * execute()는 하위 클래스가 재정의하지 않는 템플릿 메서드이며, 각 명령은 필요한 단계만 구현한다.
 * 검사 실패는 기존과 같이 동기 예외로 즉시 전달된다.
 */
export abstract class GuardedCommand<T> implements Command {
  constructor(protected repo: WorkspaceRepository) {}
  execute(): Promise<void> {
    this.guard();
    const input = this.normalize();
    return this.perform(input);
  }
  /** Hook: 기본은 통과. 상태 제약이 있는 명령만 재정의한다. */
  protected guard(): void {}
  protected abstract normalize(): T;
  protected abstract perform(input: T): Promise<void>;
}
/** 작업 명령 공통: 보관된 작업은 State 객체가 거절한다. */
abstract class TaskCommand<T> extends GuardedCommand<T> {
  constructor(
    repo: WorkspaceRepository,
    protected task: Task,
  ) {
    super(repo);
  }
  protected guard() {
    stateOf(this.task).assertEditable();
  }
}
export class AddTaskCommand extends GuardedCommand<TaskInput> {
  constructor(
    repo: WorkspaceRepository,
    private input: TaskInput,
  ) {
    super(repo);
  }
  protected normalize() {
    return { ...this.input, text: requiredText(this.input.text) };
  }
  protected perform(input: TaskInput) {
    return this.repo.addTask(input);
  }
}
export class EditTaskCommand extends TaskCommand<string> {
  constructor(
    repo: WorkspaceRepository,
    task: Task,
    private text: string,
  ) {
    super(repo, task);
  }
  protected normalize() {
    return requiredText(this.text);
  }
  protected perform(text: string) {
    return this.repo.editTask(this.task, text);
  }
}
export class ToggleTaskCommand extends TaskCommand<void> {
  protected normalize() {}
  protected perform() {
    return this.repo.toggleTask(this.task);
  }
}
export class ArchiveTaskCommand extends TaskCommand<void> {
  protected normalize() {}
  protected perform() {
    return this.repo.archiveTask(this.task);
  }
}
type PlanText = Pick<PlanInput, 'title' | 'solution'>;
function planText<T extends PlanText>(input: T): T {
  return {
    ...input,
    title: requiredText(input.title, 120),
    solution: requiredText(input.solution),
  };
}
export class AddPlanCommand extends GuardedCommand<PlanInput> {
  constructor(
    repo: WorkspaceRepository,
    private input: PlanInput,
  ) {
    super(repo);
  }
  protected normalize() {
    return planText(this.input);
  }
  protected perform(input: PlanInput) {
    return this.repo.addPlan(input);
  }
}
type PlanEdit = Pick<PlanInput, 'title' | 'solution' | 'colorKey'>;
export class EditPlanCommand extends GuardedCommand<PlanEdit> {
  constructor(
    repo: WorkspaceRepository,
    private plan: WeeklyItem,
    private input: PlanEdit,
  ) {
    super(repo);
  }
  protected normalize() {
    return planText(this.input);
  }
  protected perform(input: PlanEdit) {
    return this.repo.editPlan(this.plan, input);
  }
}
export class ArchivePlanCommand extends GuardedCommand<void> {
  constructor(
    repo: WorkspaceRepository,
    private plan: WeeklyItem,
  ) {
    super(repo);
  }
  protected normalize() {}
  protected perform() {
    return this.repo.archivePlan(this.plan);
  }
}

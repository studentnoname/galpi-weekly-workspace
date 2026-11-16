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
export class AddTaskCommand implements Command {
  constructor(
    private repo: WorkspaceRepository,
    private input: TaskInput,
  ) {}
  execute() {
    return this.repo.addTask({ ...this.input, text: requiredText(this.input.text) });
  }
}
export class EditTaskCommand implements Command {
  constructor(
    private repo: WorkspaceRepository,
    private task: Task,
    private text: string,
  ) {}
  execute() {
    stateOf(this.task).assertEditable();
    return this.repo.editTask(this.task, requiredText(this.text));
  }
}
export class ToggleTaskCommand implements Command {
  constructor(
    private repo: WorkspaceRepository,
    private task: Task,
  ) {}
  execute() {
    stateOf(this.task).assertEditable();
    return this.repo.toggleTask(this.task);
  }
}
export class ArchiveTaskCommand implements Command {
  constructor(
    private repo: WorkspaceRepository,
    private task: Task,
  ) {}
  execute() {
    stateOf(this.task).assertEditable();
    return this.repo.archiveTask(this.task);
  }
}
export class AddPlanCommand implements Command {
  constructor(
    private repo: WorkspaceRepository,
    private input: PlanInput,
  ) {}
  execute() {
    return this.repo.addPlan({
      ...this.input,
      title: requiredText(this.input.title, 120),
      solution: requiredText(this.input.solution),
    });
  }
}
export class EditPlanCommand implements Command {
  constructor(
    private repo: WorkspaceRepository,
    private plan: WeeklyItem,
    private input: Pick<PlanInput, 'title' | 'solution' | 'colorKey'>,
  ) {}
  execute() {
    return this.repo.editPlan(this.plan, {
      ...this.input,
      title: requiredText(this.input.title, 120),
      solution: requiredText(this.input.solution),
    });
  }
}
export class ArchivePlanCommand implements Command {
  constructor(
    private repo: WorkspaceRepository,
    private plan: WeeklyItem,
  ) {}
  execute() {
    return this.repo.archivePlan(this.plan);
  }
}

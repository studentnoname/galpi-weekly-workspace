import { AppError, type Task } from './model';
export interface TaskState {
  assertEditable(): void;
  toggle(): Task['status'];
}
class PendingState implements TaskState {
  assertEditable() {}
  toggle(): Task['status'] {
    return 'completed';
  }
}
class CompletedState implements TaskState {
  assertEditable() {}
  toggle(): Task['status'] {
    return 'pending';
  }
}
class ArchivedState implements TaskState {
  assertEditable(): never {
    throw new AppError('보관한 항목은 수정할 수 없어요', 'archived');
  }
  toggle(): never {
    return this.assertEditable();
  }
}
export function stateOf(task: Task): TaskState {
  return task.archivedAt !== null
    ? new ArchivedState()
    : task.status === 'completed'
      ? new CompletedState()
      : new PendingState();
}

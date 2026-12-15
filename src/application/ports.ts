import type { ColorKey, Revision, Task, WeeklyItem, Workspace } from '../domain/model';
export interface PlanInput {
  weekStart: string;
  title: string;
  solution: string;
  colorKey?: ColorKey;
}
export interface TaskInput {
  date: string;
  text: string;
  weeklyItemId: string | null;
}
export interface WorkspaceRepository {
  watch(next: (data: Workspace) => void, error: (error: Error) => void): () => void;
  addPlan(input: PlanInput): Promise<void>;
  editPlan(
    plan: WeeklyItem,
    input: Pick<PlanInput, 'title' | 'solution' | 'colorKey'>,
  ): Promise<void>;
  archivePlan(plan: WeeklyItem): Promise<void>;
  addTask(input: TaskInput): Promise<void>;
  editTask(task: Task, text: string): Promise<void>;
  toggleTask(task: Task): Promise<void>;
  archiveTask(task: Task): Promise<void>;
  revisions(taskId: string): Promise<Revision[]>;
}
export interface Account {
  uid: string;
  email: string | null;
}
export interface AuthPort {
  subscribe(next: (account: Account | null) => void): () => void;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
}

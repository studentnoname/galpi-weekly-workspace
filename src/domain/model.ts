export const COLORS = {
  orange: { name: '주황', hex: '#C2540A' },
  teal: { name: '청록', hex: '#13777A' },
  plum: { name: '자주', hex: '#9C2F7A' },
  green: { name: '초록', hex: '#2E7D4F' },
  ochre: { name: '겨자', hex: '#8A6800' },
  slate: { name: '슬레이트', hex: '#4A5A73' },
} as const;
export type ColorKey = keyof typeof COLORS;
export const COLOR_KEYS = Object.keys(COLORS) as ColorKey[];
export interface WeeklyItem {
  id: string;
  weekStart: string;
  title: string;
  solution: string;
  colorKey: ColorKey;
  revision: number;
  archivedAt: number | null;
  createdAt: number;
  updatedAt: number;
}
export interface Task {
  id: string;
  date: string;
  weeklyItemId: string | null;
  weeklyTitleSnapshot: string | null;
  text: string;
  status: 'pending' | 'completed';
  revision: number;
  historyCount: number;
  completedAt: number | null;
  archivedAt: number | null;
  createdAt: number;
  updatedAt: number;
}
export interface Revision {
  id: string;
  text: string;
  previousRevision: number;
  replacedAt: number;
}
export interface Workspace {
  plans: WeeklyItem[];
  tasks: Task[];
  savedAt: number | null;
  pending: boolean;
}
export const EMPTY_WORKSPACE: Workspace = { plans: [], tasks: [], savedAt: null, pending: false };
export class AppError extends Error {
  constructor(
    message: string,
    public readonly code = 'validation',
  ) {
    super(message);
    this.name = 'AppError';
  }
}
export class ConflictError extends AppError {
  constructor(public readonly latest: Task | WeeklyItem) {
    super('다른 기기에서 먼저 수정했어요', 'conflict');
  }
}
export function requiredText(value: string, max = 10000) {
  const text = value.trim();
  if (!text) throw new AppError('내용을 입력해 주세요');
  if (Array.from(text).length > max) throw new AppError(`${max}자 이하로 입력해 주세요`);
  return text;
}
export function canCollapse(text: string) {
  return Array.from(text).length > 90;
}
export function errorMessage(error: unknown) {
  if (error instanceof AppError) return error.message;
  return '저장하지 못했어요. 입력은 그대로 있어요.';
}

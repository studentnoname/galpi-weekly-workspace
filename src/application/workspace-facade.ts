import { PastWorkRange, WeeklyRange, elapsedDays, type DateRangeStrategy } from '../domain/dates';
import type { Workspace } from '../domain/model';
export class DailyWorkspaceFacade {
  constructor(
    private weekly: DateRangeStrategy = new WeeklyRange(),
    private past: DateRangeStrategy = new PastWorkRange(),
  ) {}
  compose(data: Workspace, today: string, selectedDate: string) {
    const current = this.weekly.range(today),
      selected = this.weekly.range(selectedDate),
      past = this.past.range(today);
    const active = data.tasks.filter((t) => t.archivedAt === null);
    const todayTasks = active
      .filter((t) => t.date === today)
      .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
    const previousDate =
      active
        .filter((t) => t.date >= past.start && t.date <= past.end)
        .map((t) => t.date)
        .sort()
        .at(-1) ?? null;
    const sortPlans = (a: Workspace['plans'][number], b: Workspace['plans'][number]) =>
      a.createdAt - b.createdAt || a.id.localeCompare(b.id);
    return {
      current,
      selected,
      todayTasks,
      currentPlans: data.plans
        .filter((p) => p.weekStart === current.start && p.archivedAt === null)
        .sort(sortPlans),
      selectedPlans: data.plans
        .filter((p) => p.weekStart === selected.start && p.archivedAt === null)
        .sort(sortPlans),
      previous: previousDate
        ? {
            date: previousDate,
            days: elapsedDays(today, previousDate),
            tasks: active.filter((t) => t.date === previousDate),
          }
        : null,
      archivedPlans: data.plans
        .filter((p) => p.archivedAt !== null)
        .sort((a, b) => b.archivedAt! - a.archivedAt!),
      archivedTasks: data.tasks
        .filter((t) => t.archivedAt !== null)
        .sort((a, b) => b.archivedAt! - a.archivedAt!),
      initialPage: todayTasks.length ? ('today' as const) : ('weekly' as const),
    };
  }
}

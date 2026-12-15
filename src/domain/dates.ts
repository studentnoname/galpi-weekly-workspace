const koreaDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
export function todayKST(now: Date = new Date()): string {
  const parts = koreaDate.formatToParts(now);
  return ['year', 'month', 'day']
    .map((type) => parts.find((p) => p.type === type)!.value)
    .join('-');
}
export function addDays(date: string, count: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + count);
  return d.toISOString().slice(0, 10);
}
export function weekStart(date: string) {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -(day + 6) % 7);
}
export function elapsedDays(today: string, previous: string) {
  return Math.round(
    (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${previous}T00:00:00Z`)) / 86400000,
  );
}
export function shortDate(date: string) {
  const [, m, d] = date.split('-');
  return `${Number(m)}.${d}`;
}
export function weekLabel(start: string) {
  const [, m, d] = start.split('-').map(Number);
  return `${m}월 ${Math.floor((d - 1) / 7) + 1}주`;
}
export function timeLabel(timestamp: number) {
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(timestamp));
}
export interface DateRangeStrategy {
  range(date: string): { start: string; end: string };
}
export class WeeklyRange implements DateRangeStrategy {
  range(date: string) {
    const start = weekStart(date);
    return { start, end: addDays(start, 6) };
  }
}
export class PastWorkRange implements DateRangeStrategy {
  range(date: string) {
    return { start: '0001-01-01', end: addDays(date, -1) };
  }
}

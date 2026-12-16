export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayISO(): string {
  return formatDateISO(new Date());
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysISO(iso: string, days: number): string {
  const dt = parseISODate(iso);
  dt.setDate(dt.getDate() + days);
  return formatDateISO(dt);
}

export function diffDaysISO(fromISO: string, toISO: string): number {
  const a = parseISODate(fromISO);
  const b = parseISODate(toISO);
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((b.getTime() - a.getTime()) / msPerDay);
}

export function getDateRangeISO(startISO: string, endISO: string): string[] {
  const result: string[] = [];
  const total = diffDaysISO(startISO, endISO);
  if (total < 0) return result;
  for (let i = 0; i <= total; i++) {
    result.push(addDaysISO(startISO, i));
  }
  return result;
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function formatFriendlyDate(iso: string): string {
  const dt = parseISODate(iso);
  const m = dt.getMonth() + 1;
  const d = dt.getDate();
  const wd = WEEKDAYS[dt.getDay()];
  return `${m}月${d}日 ${wd}`;
}

export function formatShortDate(iso: string): string {
  const dt = parseISODate(iso);
  return `${dt.getMonth() + 1}/${dt.getDate()}`;
}

export function getWeekdayLabel(iso: string): string {
  return WEEKDAYS[parseISODate(iso).getDay()];
}

export const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addDays(s: string, n: number): string {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

export function todayStr(): string {
  return toDateStr(new Date());
}

export function diffDays(from: string, to: string): number {
  const a = parseDate(from).getTime();
  const b = parseDate(to).getTime();
  return Math.round((b - a) / 86400000);
}

export function eachDate(start: string, end: string): string[] {
  const out: string[] = [];
  const n = Math.max(0, diffDays(start, end));
  for (let i = 0; i <= n; i++) out.push(addDays(start, i));
  return out;
}

export function formatCN(dateStr: string, withYear = false): string {
  const d = parseDate(dateStr);
  return `${withYear ? `${d.getFullYear()}年` : ''}${d.getMonth() + 1}月${d.getDate()}日`;
}

export function formatShort(dateStr: string): string {
  const d = parseDate(dateStr);
  return `${d.getMonth() + 1}.${pad2(d.getDate())}`;
}

export function weekday(dateStr: string): string {
  return WEEKDAYS[parseDate(dateStr).getDay()];
}

export function monthOf(dateStr: string): number {
  return parseDate(dateStr).getMonth() + 1;
}

export function formatDateRange(start: string, end: string): string {
  const a = parseDate(start);
  const b = parseDate(end);
  if (a.getFullYear() !== b.getFullYear()) {
    return `${a.getFullYear()}年${a.getMonth() + 1}月${a.getDate()}日 - ${b.getFullYear()}年${b.getMonth() + 1}月${b.getDate()}日`;
  }
  if (a.getMonth() === b.getMonth()) {
    return `${a.getFullYear()}年${a.getMonth() + 1}月${a.getDate()}日 - ${b.getDate()}日`;
  }
  return `${a.getFullYear()}年${a.getMonth() + 1}月${a.getDate()}日 - ${b.getMonth() + 1}月${b.getDate()}日`;
}

export function tripNights(start: string, end: string): number {
  return Math.max(0, diffDays(start, end));
}

export function relativeTime(iso: string): string {
  const t = new Date(iso).getTime();
  const diff = Date.now() - t;
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
  if (diff < 86400000 * 7) return `${Math.floor(diff / 86400000)} 天前`;
  const d = new Date(iso);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function countdownText(start: string, end: string): { label: string; number: number } {
  const today = todayStr();
  if (today < start) {
    const n = diffDays(today, start);
    return { label: '距离出发还有', number: n };
  }
  if (today <= end) {
    const n = diffDays(start, today) + 1;
    return { label: '旅程进行中 · 第', number: n };
  }
  const n = diffDays(end, today);
  return { label: '旅程已结束', number: n };
}

export function minutesToHM(total: number): string {
  const h = Math.floor(total / 60);
  const m = Math.round(total % 60);
  if (h <= 0) return `${m} 分钟`;
  return `${h} 小时${m ? ` ${m} 分` : ''}`;
}

export function addMinutes(time: string, mins: number): string {
  const [h, m] = time.split(':').map(Number);
  const total = (h * 60 + m + mins) % (24 * 60);
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

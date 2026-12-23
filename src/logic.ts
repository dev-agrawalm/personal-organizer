import type { AppData, Category, Completion, Quest } from './types';

const DAY = 86_400_000;

/** Most sessions of a weekly/monthly quest suggested on a single day. */
export const MAX_PER_DAY = 2;

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function ymd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function parseYmd(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function addDays(d: Date, n: number) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

function mondayOf(d: Date) {
  const s = startOfDay(d);
  return addDays(s, -((s.getDay() + 6) % 7));
}

/** Whole days between two local midnights, robust to DST. */
function dayDiff(a: Date, b: Date) {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY);
}

/** The [start, end) window of the quest's period containing `on`. */
/** `anchor` plus `m` months, keeping its day of month but clamping to the month's length (Jan 31 + 1 → Feb 28). */
function addMonthsClamped(anchor: Date, m: number): Date {
  const first = new Date(anchor.getFullYear(), anchor.getMonth() + m, 1);
  const len = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return new Date(first.getFullYear(), first.getMonth(), Math.min(anchor.getDate(), len));
}

export function periodOf(q: Quest, on: Date): { start: Date; end: Date } {
  const n = Math.max(1, q.every);
  if (q.periodStart) {
    // Reset by hand: periods run from that exact date (e.g. Wednesday to Wednesday, the 15th to the 15th).
    const anchor = parseYmd(q.periodStart);
    if (q.unit === 'month') {
      const months = (on.getFullYear() - anchor.getFullYear()) * 12 + (on.getMonth() - anchor.getMonth());
      let k = Math.floor(months / n);
      if (addMonthsClamped(anchor, k * n) > on) k--;
      return { start: addMonthsClamped(anchor, k * n), end: addMonthsClamped(anchor, (k + 1) * n) };
    }
    const len = q.unit === 'week' ? 7 * n : n;
    const start = addDays(anchor, Math.floor(dayDiff(anchor, on) / len) * len);
    return { start, end: addDays(start, len) };
  }
  const anchor = parseYmd(q.createdAt.slice(0, 10));
  if (q.unit === 'day') {
    const k = Math.floor(dayDiff(anchor, on) / n);
    const start = addDays(anchor, k * n);
    return { start, end: addDays(start, n) };
  }
  if (q.unit === 'week') {
    const a = mondayOf(anchor);
    const k = Math.floor(dayDiff(a, on) / (7 * n));
    const start = addDays(a, k * 7 * n);
    return { start, end: addDays(start, 7 * n) };
  }
  const months = (on.getFullYear() - anchor.getFullYear()) * 12 + (on.getMonth() - anchor.getMonth());
  const k = Math.floor(months / n);
  const start = new Date(anchor.getFullYear(), anchor.getMonth() + k * n, 1);
  return { start, end: new Date(start.getFullYear(), start.getMonth() + n, 1) };
}

export function periodLabel(q: Quest): string {
  if (q.every === 1) return { day: 'today', week: 'this week', month: 'this month' }[q.unit];
  return `this ${q.every}-${q.unit} cycle`;
}

export function frequencyLabel(q: Quest): string {
  const times = q.target === 1 ? 'once' : q.target === 2 ? 'twice' : `${q.target}×`;
  const per = q.every === 1 ? q.unit : `${q.every} ${q.unit}s`;
  return `${times} every ${per}`;
}

export interface QuestStatus {
  quest: Quest;
  done: number;
  target: number;
  doneToday: number;
  /** Sessions still needed today to stay on pace */
  neededToday: number;
  daysLeft: number;
  complete: boolean;
  /** 0..1+, how far behind pace (higher = more urgent) */
  urgency: number;
  periodStart: Date;
  periodEnd: Date;
}

export function questStatus(q: Quest, completions: Completion[], on: Date): QuestStatus {
  const { start, end } = periodOf(q, on);
  const today = startOfDay(on);
  const tomorrow = addDays(today, 1);
  let done = 0;
  let doneToday = 0;
  for (const c of completions) {
    if (c.questId !== q.id) continue;
    const t = new Date(c.at);
    if (t >= start && t < end) {
      done++;
      if (t >= today && t < tomorrow) doneToday++;
    }
  }
  const daysLeft = Math.max(1, dayDiff(today, end));
  // A quest created mid-period only owes its share of the days that were left
  // (not after a reset: that period starts on the chosen date, with the full target).
  const created = parseYmd(q.createdAt.slice(0, 10));
  let target = q.target;
  if (!q.periodStart && created > start) {
    const share = dayDiff(created, end) / dayDiff(start, end);
    target = Math.max(q.unit === 'day' ? q.target : 0, Math.round(q.target * share));
  }
  const remainingBeforeToday = Math.max(0, target - (done - doneToday));
  // Never pile more than MAX_PER_DAY sessions of a non-daily quest onto one day.
  const cap = q.unit === 'day' ? Infinity : MAX_PER_DAY;
  const paceToday = Math.min(cap, Math.ceil(remainingBeforeToday / daysLeft));
  const remaining = Math.max(0, target - done);
  const neededToday = paceToday - doneToday;
  return {
    quest: q,
    done,
    target,
    doneToday,
    neededToday: Math.max(0, Math.min(neededToday, remaining)),
    daysLeft,
    complete: target > 0 && done >= target,
    urgency: remaining / daysLeft,
    periodStart: start,
    periodEnd: end,
  };
}

export function allStatuses(data: AppData, on: Date): QuestStatus[] {
  return data.quests
    .filter((q) => q.active)
    .map((q) => questStatus(q, data.completions, on))
    .sort((a, b) => b.urgency - a.urgency || a.quest.name.localeCompare(b.quest.name));
}

/** Quest sessions logged since Monday. */
export function sessionsThisWeek(data: AppData, on: Date): number {
  const monday = mondayOf(on);
  return data.completions.filter((c) => new Date(c.at) >= monday).length;
}

/** Length of a planned block for a quest: its session length, or 0 (an untimed to-do). */
export function blockMinutesFor(q: Quest | undefined): number {
  return q?.minutes && q.minutes > 0 ? q.minutes : 0;
}

export function streakDays(data: AppData, on: Date): number {
  const days = new Set(data.completions.map((c) => ymd(new Date(c.at))));
  let d = startOfDay(on);
  if (!days.has(ymd(d))) d = addDays(d, -1);
  let n = 0;
  while (days.has(ymd(d))) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export function daysUntil(end: Date, on: Date): string {
  const n = dayDiff(on, end);
  if (n <= 1) return 'ends today';
  if (n === 2) return 'ends tomorrow';
  return `${n} days left`;
}

/** 45 → "45 min", 60 → "1 h", 90 → "1 h 30 min". */
export function fmtMinutes(m: number): string {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

/** Categories used before the necessary / desirable / optional split, and where they went. */
const OLD_CATEGORIES: Record<string, Category> = {
  selfcare: 'necessary',
  home: 'necessary',
  body: 'desirable',
  art: 'desirable',
  mind: 'desirable',
  misc: 'optional',
};

/** Moves quests saved with an old category onto the current ones. Returns the same object if nothing changed. */
export function migrateData(d: AppData): AppData {
  const valid = (c: string): c is Category => c === 'necessary' || c === 'desirable' || c === 'optional';
  if (d.quests.every((q) => valid(q.category))) return d;
  return {
    ...d,
    quests: d.quests.map((q) => (valid(q.category) ? q : { ...q, category: OLD_CATEGORIES[q.category] ?? 'optional' })),
  };
}

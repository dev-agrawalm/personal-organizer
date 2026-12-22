import { describe, expect, it } from 'vitest';
import { XP_PER_SESSION, blockMinutesFor, DEFAULT_BLOCK_MINUTES, frequencyLabel, levelInfo, periodOf, questStatus, streakDays, totalXp, xpFor, ymd } from './logic';
import { seedData } from './store';
import type { Completion, Quest } from './types';

const quest = (p: Partial<Quest> = {}): Quest => ({
  id: 'q',
  name: 'Choreo',
  emoji: '🎼',
  category: 'art',
  target: 2,
  every: 1,
  unit: 'week',
  goal: '',
  reward: '',
  active: true,
  createdAt: '2026-11-01',
  ...p,
});
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);
const done = (d: Date, questId = 'q'): Completion => ({ id: Math.random().toString(), questId, at: d.toISOString() });

describe('periodOf', () => {
  it('weekly periods run Monday to Monday', () => {
    const { start, end } = periodOf(quest(), at(2026, 12, 16)); // Wednesday
    expect(ymd(start)).toBe('2026-12-14');
    expect(ymd(end)).toBe('2026-12-21');
  });
  it('daily periods cover one day', () => {
    const { start, end } = periodOf(quest({ unit: 'day' }), at(2026, 12, 16));
    expect(ymd(start)).toBe('2026-12-16');
    expect(ymd(end)).toBe('2026-12-17');
  });
  it('multi-day periods are anchored to the creation date', () => {
    const q = quest({ unit: 'day', every: 3, createdAt: '2026-12-01' });
    expect(ymd(periodOf(q, at(2026, 12, 3)).start)).toBe('2026-12-01');
    expect(ymd(periodOf(q, at(2026, 12, 4)).start)).toBe('2026-12-04');
  });
  it('monthly periods follow calendar months, including multi-month cycles', () => {
    const q = quest({ unit: 'month', every: 2, createdAt: '2026-11-15' });
    const p = periodOf(q, at(2026, 12, 20));
    expect(ymd(p.start)).toBe('2026-11-01');
    expect(ymd(p.end)).toBe('2027-01-01');
  });
  it('handles year boundaries for weeks', () => {
    const p = periodOf(quest(), at(2027, 1, 1));
    expect(ymd(p.start)).toBe('2026-12-28');
  });
});

describe('questStatus', () => {
  it('spreads weekly sessions over the remaining days', () => {
    expect(questStatus(quest(), [], at(2026, 12, 16)).neededToday).toBe(1); // 2 left, 5 days
    expect(questStatus(quest({ target: 1 }), [], at(2026, 12, 14)).neededToday).toBe(1);
  });
  it('drops today’s need once a session is logged', () => {
    const s = questStatus(quest(), [done(at(2026, 12, 16, 9))], at(2026, 12, 16));
    expect(s.done).toBe(1);
    expect(s.doneToday).toBe(1);
    expect(s.neededToday).toBe(0);
    expect(s.complete).toBe(false);
  });
  it('caps catch-up sessions of a weekly quest at 2 per day', () => {
    const s = questStatus(quest({ target: 5 }), [], at(2026, 12, 20)); // Sunday, last day
    expect(s.neededToday).toBe(2);
  });
  it('does not cap daily quests', () => {
    expect(questStatus(quest({ unit: 'day', target: 3 }), [], at(2026, 12, 20)).neededToday).toBe(3);
  });
  it('marks the period complete when the target is met', () => {
    const cs = [done(at(2026, 12, 14)), done(at(2026, 12, 15))];
    const s = questStatus(quest(), cs, at(2026, 12, 16));
    expect(s.complete).toBe(true);
    expect(s.neededToday).toBe(0);
  });
  it('ignores completions from other periods and other quests', () => {
    const cs = [done(at(2026, 12, 13)), done(at(2026, 12, 15), 'other')];
    expect(questStatus(quest(), cs, at(2026, 12, 16)).done).toBe(0);
  });
  it('prorates the goal in the week a quest is created', () => {
    const sun = questStatus(quest({ target: 3, createdAt: '2026-12-20' }), [], at(2026, 12, 20));
    expect(sun.target).toBe(0);
    expect(sun.complete).toBe(false);
    expect(sun.neededToday).toBe(0);
    const thu = questStatus(quest({ target: 3, createdAt: '2026-12-17' }), [], at(2026, 12, 17));
    expect(thu.target).toBe(2); // 4 of 7 days left
    const nextWeek = questStatus(quest({ target: 3, createdAt: '2026-12-20' }), [], at(2026, 12, 21));
    expect(nextWeek.target).toBe(3);
  });
  it('never prorates daily quests to zero', () => {
    expect(questStatus(quest({ unit: 'day', target: 2, createdAt: '2026-12-20' }), [], at(2026, 12, 20)).target).toBe(2);
  });
});

describe('xp and levels', () => {
  it('gives the same xp for every session', () => {
    expect(xpFor(quest())).toBe(XP_PER_SESSION);
  });
  it('uses increasing level thresholds', () => {
    expect(levelInfo(0)).toEqual({ level: 1, into: 0, need: 50 });
    expect(levelInfo(49).level).toBe(1);
    expect(levelInfo(50)).toEqual({ level: 2, into: 0, need: 100 });
    expect(levelInfo(150)).toEqual({ level: 3, into: 0, need: 150 });
  });
  it('totals xp only for quests that still exist', () => {
    const d = { ...seedData(), completions: [] as Completion[] };
    const q = d.quests[0];
    d.completions = [done(new Date(), q.id), done(new Date(), 'deleted')];
    expect(totalXp(d)).toBe(xpFor(q));
  });
});

describe('streakDays', () => {
  it('counts consecutive days, allowing today to be empty so far', () => {
    const d = { ...seedData(), completions: [done(at(2026, 12, 18)), done(at(2026, 12, 19))] };
    expect(streakDays(d, at(2026, 12, 20))).toBe(2);
    expect(streakDays(d, at(2026, 12, 21))).toBe(0);
  });
});

describe('frequencyLabel', () => {
  it('reads naturally', () => {
    expect(frequencyLabel(quest())).toBe('twice every week');
    expect(frequencyLabel(quest({ target: 1, every: 2, unit: 'month' }))).toBe('once every 2 months');
    expect(frequencyLabel(quest({ target: 4 }))).toBe('4× every week');
  });
});

describe('blockMinutesFor', () => {
  const b = (date: string, start: string, minutes: number, questId = 'q') => ({ id: date + start, date, start, questId, minutes, done: false });
  it('defaults when the quest was never planned', () => {
    expect(blockMinutesFor('q', [])).toBe(DEFAULT_BLOCK_MINUTES);
  });
  it('reuses the most recently planned length for that quest', () => {
    const blocks = [b('2026-12-20', '18:00', 45), b('2026-12-21', '09:00', 60), b('2026-12-21', '08:00', 15), b('2026-12-22', '09:00', 90, 'other')];
    expect(blockMinutesFor('q', blocks)).toBe(60);
  });
});

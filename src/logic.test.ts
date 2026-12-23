import { describe, expect, it } from 'vitest';
import { migrateData, blockMinutesFor, fmtMinutes, frequencyLabel, periodOf, questStatus, sessionsThisWeek, streakDays, ymd } from './logic';
import { seedData } from './store';
import type { Completion, Quest } from './types';

const quest = (p: Partial<Quest> = {}): Quest => ({
  id: 'q',
  name: 'Choreo',
  emoji: '🎼',
  category: 'desirable',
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

describe('reset period (periodStart)', () => {
  it('weekly periods run from the reset day, e.g. Wednesday to Wednesday', () => {
    const q = quest({ periodStart: '2026-12-16' });
    expect(ymd(periodOf(q, at(2026, 12, 22)).start)).toBe('2026-12-16');
    expect(ymd(periodOf(q, at(2026, 12, 22)).end)).toBe('2026-12-23');
    expect(ymd(periodOf(q, at(2026, 12, 23)).start)).toBe('2026-12-23');
  });
  it('daily and multi-day periods count from the reset date', () => {
    const q = quest({ unit: 'day', every: 3, periodStart: '2026-12-10' });
    expect(ymd(periodOf(q, at(2026, 12, 12)).start)).toBe('2026-12-10');
    expect(ymd(periodOf(q, at(2026, 12, 13)).start)).toBe('2026-12-13');
  });
  it('monthly periods run from that day of the month', () => {
    const q = quest({ unit: 'month', periodStart: '2026-11-15' });
    expect(ymd(periodOf(q, at(2026, 12, 14)).start)).toBe('2026-11-15');
    expect(ymd(periodOf(q, at(2026, 12, 15)).start)).toBe('2026-12-15');
    expect(ymd(periodOf(q, at(2026, 12, 15)).end)).toBe('2027-01-15');
  });
  it('a reset on the 31st falls back to the last day of shorter months', () => {
    const q = quest({ unit: 'month', periodStart: '2027-01-31' });
    const feb = periodOf(q, at(2027, 2, 28));
    expect(ymd(feb.start)).toBe('2027-02-28');
    expect(ymd(feb.end)).toBe('2027-03-31');
    expect(ymd(periodOf(q, at(2027, 2, 27)).start)).toBe('2027-01-31');
  });
  it('starts at 0 with the full target; earlier sessions stay in the past period', () => {
    const q = quest({ target: 3, createdAt: '2026-12-15', periodStart: '2026-12-18' });
    const s = questStatus(q, [done(at(2026, 12, 17))], at(2026, 12, 18));
    expect(s.done).toBe(0);
    expect(s.target).toBe(3);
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

describe('sessionsThisWeek', () => {
  it('counts sessions since Monday', () => {
    const d = { ...seedData(), completions: [done(at(2026, 12, 13)), done(at(2026, 12, 14, 8)), done(at(2026, 12, 16))] };
    expect(sessionsThisWeek(d, at(2026, 12, 16))).toBe(2);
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
  it('uses the quest’s session length', () => expect(blockMinutesFor(quest({ minutes: 45 }))).toBe(45));
  it('is 0 (an untimed to-do) without a session length', () => {
    expect(blockMinutesFor(quest())).toBe(0);
    expect(blockMinutesFor(undefined)).toBe(0);
  });
});

describe('fmtMinutes', () => {
  it('formats hours and minutes', () => {
    expect(fmtMinutes(45)).toBe('45 min');
    expect(fmtMinutes(60)).toBe('1 h');
    expect(fmtMinutes(150)).toBe('2 h 30 min');
  });
});

describe('migrateData', () => {
  it('maps old categories onto necessary / desirable / optional, keeping everything else', () => {
    const d = seedData();
    const old = { ...d, quests: [
      { ...quest({ id: 'a' }), category: 'selfcare' },
      { ...quest({ id: 'b' }), category: 'home' },
      { ...quest({ id: 'c' }), category: 'art' },
      { ...quest({ id: 'd' }), category: 'misc' },
      { ...quest({ id: 'e' }), category: 'necessary' },
    ] as unknown as Quest[] };
    const out = migrateData(old);
    expect(out.quests.map((q) => q.category)).toEqual(['necessary', 'necessary', 'desirable', 'optional', 'necessary']);
    expect(out.quests[2].id).toBe('c');
    expect(out.completions).toBe(old.completions);
  });
  it('leaves current data untouched', () => {
    const d = seedData();
    expect(migrateData(d)).toBe(d);
  });
});

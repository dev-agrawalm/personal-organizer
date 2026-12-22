export type PeriodUnit = 'day' | 'week' | 'month';

export type Category = 'body' | 'art' | 'mind' | 'home' | 'selfcare' | 'misc';

export interface Quest {
  id: string;
  name: string;
  emoji: string;
  category: Category;
  /** How many sessions per period, e.g. 2 */
  target: number;
  /** Period length, e.g. every 1 week */
  every: number;
  unit: PeriodUnit;
  /** The long-term end goal this quest serves */
  goal: string;
  /** Optional session length in minutes. Without one the quest is a simple done/not-done task. */
  minutes?: number;
  /** Optional custom reward when the period goal is met */
  reward: string;
  active: boolean;
  createdAt: string; // ISO date, anchors multi-day/week/month periods
  /** Set by "Reset period" (YYYY-MM-DD): periods count from this date instead of Monday / the 1st. */
  periodStart?: string;
}

export interface Completion {
  id: string;
  questId: string;
  at: string; // ISO datetime
  blockId?: string;
}

export interface PlanBlock {
  id: string;
  date: string; // YYYY-MM-DD
  start: string; // HH:MM
  questId: string;
  /** 0 = a to-do with no time slot (quest has no session length) */
  minutes: number;
  done: boolean;
}

/** A one-off task or chore for a specific day (not a repeating quest). */
export interface DayTask {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  start?: string; // HH:MM, optional
  done: boolean;
}

export interface AppData {
  version: 1;
  quests: Quest[];
  completions: Completion[];
  blocks: PlanBlock[];
  /** Optional so data saved before day tasks existed still loads. */
  tasks?: DayTask[];
  rewards: string[];
  soundOn: boolean;
  /** ms timestamp of the last local edit; newest copy wins when syncing */
  updatedAt?: number;
}

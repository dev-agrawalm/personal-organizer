import { useCallback, useEffect, useState } from 'react';
import type { AppData, Quest } from './types';
import { uid, ymd } from './logic';

const KEY = 'quest-scheduler:v1';

const q = (p: Omit<Quest, 'id' | 'active' | 'createdAt' | 'reward'> & { reward?: string }): Quest => ({
  id: uid(),
  active: true,
  createdAt: ymd(new Date()),
  reward: '',
  ...p,
});

export function seedData(): AppData {
  return {
    version: 1,
    soundOn: true,
    rewards: [
      'Go have a treat 🍫',
      'Take a guilt-free 20 min break 🛋️',
      'Put on your favourite song and vibe 🎶',
      'Make yourself a nice drink ☕',
      'You earned a walk outside 🌤️',
    ],
    quests: [
      q({ name: 'Physical conditioning', emoji: '💪', category: 'body', target: 3, every: 1, unit: 'week', minutes: 45, goal: 'Build strength and stamina' }),
      q({ name: 'Dance practice', emoji: '🕺', category: 'art', target: 3, every: 1, unit: 'week', minutes: 30, goal: 'Clean technique and freestyle confidence' }),
      q({ name: 'Choreo session', emoji: '🎼', category: 'art', target: 2, every: 1, unit: 'week', minutes: 60, goal: 'Finish a full piece' }),
      q({ name: 'Programming practice', emoji: '💻', category: 'mind', target: 4, every: 1, unit: 'week', minutes: 45, goal: 'Ship personal projects' }),
      q({ name: 'Cook a meal', emoji: '🍳', category: 'home', target: 4, every: 1, unit: 'week', minutes: 45, goal: 'Eat well, learn new recipes' }),
      q({ name: 'Brush teeth', emoji: '🪥', category: 'selfcare', target: 2, every: 1, unit: 'day', minutes: 3, goal: 'Healthy teeth' }),
      q({ name: 'Shower', emoji: '🚿', category: 'selfcare', target: 1, every: 1, unit: 'day', minutes: 15, goal: 'Feel fresh' }),
      q({ name: 'D&D campaign prep', emoji: '🐉', category: 'art', target: 2, every: 1, unit: 'week', minutes: 60, goal: 'Be ready for next session', reward: 'Roll a d20 for a bonus treat 🎲' }),
    ],
    completions: [],
    blocks: [],
  };
}

function load(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as AppData;
  } catch {
    /* fall through */
  }
  return seedData();
}

/**
 * All app state lives in one JSON object. Persisted to localStorage for now;
 * this is the single place to swap in cloud sync later.
 */
export function useAppData() {
  const [data, setData] = useState<AppData>(load);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      /* storage unavailable (e.g. private mode); keep working in memory */
    }
  }, [data]);

  // Keep tabs in sync (e.g. app open twice).
  useEffect(() => {
    const on = (e: StorageEvent) => {
      if (e.key === KEY && e.newValue) setData(JSON.parse(e.newValue));
    };
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }, []);

  const update = useCallback((fn: (d: AppData) => AppData) => setData((d) => fn(d)), []);
  return [data, update] as const;
}

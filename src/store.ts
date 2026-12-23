import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { onSession, pullState, pushState, subscribeState } from './cloud';
import { migrateData } from './logic';
import { resolveSync, type SyncStatus } from './sync';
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
      q({ name: 'Physical conditioning', emoji: '💪', category: 'desirable', target: 3, every: 1, unit: 'week', minutes: 45, goal: 'Build strength and stamina' }),
      q({ name: 'Dance practice', emoji: '🕺', category: 'desirable', target: 3, every: 1, unit: 'week', minutes: 30, goal: 'Clean technique and freestyle confidence' }),
      q({ name: 'Choreo session', emoji: '🎼', category: 'desirable', target: 2, every: 1, unit: 'week', minutes: 60, goal: 'Finish a full piece' }),
      q({ name: 'Programming practice', emoji: '💻', category: 'desirable', target: 4, every: 1, unit: 'week', minutes: 45, goal: 'Ship personal projects' }),
      q({ name: 'Cook a meal', emoji: '🍳', category: 'necessary', target: 4, every: 1, unit: 'week', minutes: 45, goal: 'Eat well, learn new recipes' }),
      q({ name: 'Brush teeth', emoji: '🪥', category: 'necessary', target: 2, every: 1, unit: 'day', minutes: 3, goal: 'Healthy teeth' }),
      q({ name: 'Shower', emoji: '🚿', category: 'necessary', target: 1, every: 1, unit: 'day', minutes: 15, goal: 'Feel fresh' }),
      q({ name: 'D&D campaign prep', emoji: '🐉', category: 'desirable', target: 2, every: 1, unit: 'week', minutes: 60, goal: 'Be ready for next session', reward: 'Roll a d20 for a bonus treat 🎲' }),
    ],
    completions: [],
    blocks: [],
    tasks: [],
  };
}

function load(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return migrateData(JSON.parse(raw) as AppData);
  } catch {
    /* fall through */
  }
  return seedData();
}

export interface Sync {
  session: Session | null;
  status: SyncStatus;
  error: string;
}

/**
 * All app state lives in one JSON object. It is saved on the device and, once signed in,
 * mirrored to Supabase: the most recently edited copy wins, and other devices get live updates.
 */
export function useAppData() {
  const [data, setData] = useState<AppData>(load);
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<SyncStatus>('local');
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const userId = session?.user.id;
  /** updatedAt of the copy known to be in the cloud */
  const synced = useRef(0);
  const dataRef = useRef(data);

  useEffect(() => {
    dataRef.current = data;
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      /* storage unavailable (e.g. private mode); keep working in memory */
    }
  }, [data]);

  // Keep tabs in sync (e.g. app open twice).
  useEffect(() => {
    const on = (e: StorageEvent) => {
      if (e.key === KEY && e.newValue) setData(migrateData(JSON.parse(e.newValue)));
    };
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }, []);

  useEffect(() => onSession(setSession), []);

  const fail = (e: unknown) => {
    setStatus(navigator.onLine ? 'error' : 'offline');
    setError(e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e));
  };

  // Connect: decide which copy wins, then listen for other devices.
  useEffect(() => {
    if (!userId) {
      setStatus('local');
      setReady(false);
      return;
    }
    let cancelled = false;
    const connect = async () => {
      setStatus('syncing');
      try {
        const remote = await pullState(userId);
        if (cancelled) return;
        const local = dataRef.current;
        const dir = resolveSync(local, remote);
        if (dir === 'pull' && remote) {
          synced.current = remote.updatedAt;
          setData(migrateData(remote.data));
        } else if (dir === 'push') {
          const out = local.updatedAt ? local : { ...local, updatedAt: Date.now() };
          await pushState(userId, out);
          synced.current = out.updatedAt!;
          if (out !== local) setData(out);
        } else if (remote) {
          synced.current = remote.updatedAt;
        }
        if (cancelled) return;
        setReady(true);
        setStatus('synced');
        setError('');
      } catch (e) {
        if (!cancelled) fail(e);
      }
    };
    connect();
    const unsub = subscribeState(userId, (r) => {
      if (r.updatedAt > (dataRef.current.updatedAt ?? 0)) {
        synced.current = r.updatedAt;
        setData(migrateData(r.data));
      }
    });
    const onVisible = () => document.visibilityState === 'visible' && connect();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', connect);
    return () => {
      cancelled = true;
      unsub();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', connect);
    };
  }, [userId]);

  // Push local edits once connected (debounced).
  useEffect(() => {
    if (!userId || !ready) return;
    const u = data.updatedAt ?? 0;
    if (u <= synced.current) return;
    setStatus('syncing');
    const t = window.setTimeout(async () => {
      try {
        await pushState(userId, data);
        synced.current = Math.max(synced.current, u);
        setStatus('synced');
        setError('');
      } catch (e) {
        fail(e);
      }
    }, 800);
    return () => window.clearTimeout(t);
  }, [data, userId, ready]);

  const update = useCallback((fn: (d: AppData) => AppData) => setData((d) => ({ ...fn(d), updatedAt: Date.now() })), []);
  const sync: Sync = { session, status, error };
  return [data, update, sync] as const;
}

import { vi } from 'vitest';
import type { Session } from '@supabase/supabase-js';
import type { RemoteState } from '../cloud';
import type { AppData } from '../types';

/** In-memory stand-in for Supabase, controllable from tests. */
export const cloud = {
  session: null as Session | null,
  row: null as RemoteState | null,
  listeners: [] as ((s: RemoteState) => void)[],
  reset() {
    this.session = null;
    this.row = null;
    this.listeners = [];
  },
  /** Simulate another device writing. */
  remoteWrite(data: AppData, updatedAt: number) {
    this.row = { data, updatedAt };
    this.listeners.forEach((l) => l({ data, updatedAt }));
  },
};

export const fakeCloud = {
  supabase: {},
  onSession: (cb: (s: Session | null) => void) => {
    cb(cloud.session);
    return () => {};
  },
  pullState: vi.fn(async () => cloud.row),
  pushState: vi.fn(async (_uid: string, data: AppData) => {
    if (!cloud.row || (data.updatedAt ?? 0) >= cloud.row.updatedAt) cloud.row = { data, updatedAt: data.updatedAt ?? 0 };
  }),
  subscribeState: (_uid: string, cb: (s: RemoteState) => void) => {
    cloud.listeners.push(cb);
    return () => {
      cloud.listeners = cloud.listeners.filter((l) => l !== cb);
    };
  },
  signIn: vi.fn(async () => ({ data: { session: null }, error: null })),
  signUp: vi.fn(async () => ({ data: { session: null }, error: null })),
  signOut: vi.fn(async () => ({ error: null })),
};

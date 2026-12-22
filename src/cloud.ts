import { createClient, type Session } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from './config';
import type { AppData } from './types';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
});

export interface RemoteState {
  data: AppData;
  updatedAt: number;
}

export async function pullState(userId: string): Promise<RemoteState | null> {
  const { data, error } = await supabase.from('app_state').select('data, updated_at').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data ? { data: data.data as AppData, updatedAt: Number(data.updated_at) } : null;
}

export async function pushState(userId: string, state: AppData): Promise<void> {
  const { error } = await supabase
    .from('app_state')
    .upsert({ user_id: userId, data: state, updated_at: state.updatedAt ?? 0 });
  if (error) throw error;
}

/** Calls `onChange` when another device writes this user's row. Returns an unsubscribe function. */
export function subscribeState(userId: string, onChange: (s: RemoteState) => void): () => void {
  const ch = supabase
    .channel(`app_state:${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'app_state', filter: `user_id=eq.${userId}` },
      (p) => {
        const row = p.new as { data?: AppData; updated_at?: number };
        if (row?.data) onChange({ data: row.data, updatedAt: Number(row.updated_at) });
      },
    )
    .subscribe();
  return () => {
    supabase.removeChannel(ch);
  };
}

export function onSession(cb: (s: Session | null) => void): () => void {
  supabase.auth.getSession().then(({ data }) => cb(data.session));
  const { data } = supabase.auth.onAuthStateChange((_e, s) => cb(s));
  return () => data.subscription.unsubscribe();
}

export const signIn = (email: string, password: string) => supabase.auth.signInWithPassword({ email, password });
export const signUp = (email: string, password: string) =>
  supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin + window.location.pathname } });
export const signOut = () => supabase.auth.signOut();

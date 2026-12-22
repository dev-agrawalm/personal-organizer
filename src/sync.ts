import type { AppData } from './types';

/**
 * Which way to sync when a device connects: the copy edited most recently wins.
 * A device that was never edited (fresh seed, updatedAt 0) always takes the cloud copy.
 */
export function resolveSync(local: AppData, remote: { updatedAt: number } | null): 'push' | 'pull' | 'none' {
  const l = local.updatedAt ?? 0;
  if (!remote) return 'push';
  if (remote.updatedAt > l) return 'pull';
  if (l > remote.updatedAt) return 'push';
  return 'none';
}

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'offline' | 'error';

export const SYNC_LABEL: Record<SyncStatus, string> = {
  local: 'Saved on this device only. Sign in under Config to sync.',
  syncing: 'Syncing…',
  synced: 'Synced',
  offline: 'Offline. Changes will sync when you are back online.',
  error: 'Sync problem. Changes are still saved on this device.',
};

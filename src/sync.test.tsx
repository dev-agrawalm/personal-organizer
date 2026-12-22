import { describe, expect, it, beforeEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Session } from '@supabase/supabase-js';
import App from './App';
import { resolveSync } from './sync';
import { seedData } from './store';
import { cloud } from './test/fakeCloud';

const KEY = 'quest-scheduler:v1';
const session = { user: { id: 'u1', email: 'me@example.com' } } as unknown as Session;

describe('resolveSync', () => {
  const at = (updatedAt?: number) => ({ ...seedData(), updatedAt });
  it('pushes when the cloud is empty', () => expect(resolveSync(at(5), null)).toBe('push'));
  it('pulls when the cloud copy is newer', () => expect(resolveSync(at(5), { updatedAt: 9 })).toBe('pull'));
  it('pushes when this device is newer', () => expect(resolveSync(at(9), { updatedAt: 5 })).toBe('push'));
  it('a never-edited device always takes the cloud copy', () => expect(resolveSync(at(undefined), { updatedAt: 1 })).toBe('pull'));
  it('does nothing when equal', () => expect(resolveSync(at(5), { updatedAt: 5 })).toBe('none'));
});

describe('cloud sync', () => {
  beforeEach(() => cloud.reset());

  it('stays local when signed out', () => {
    render(<App />);
    expect(screen.getByTitle(/Saved on this device only/)).toBeInTheDocument();
  });

  it('uploads this device’s data on first sign-in', async () => {
    cloud.session = session;
    render(<App />);
    await waitFor(() => expect(screen.getByTitle('Synced')).toBeInTheDocument());
    expect(cloud.row?.data.quests.length).toBe(seedData().quests.length);
  });

  it('replaces a fresh device’s data with the newer cloud copy', async () => {
    const remote = seedData();
    remote.quests = [{ ...remote.quests[0], name: 'Cloud quest' }];
    cloud.row = { data: { ...remote, updatedAt: 1000 }, updatedAt: 1000 };
    cloud.session = session;
    render(<App />);
    expect(await screen.findByText('Cloud quest')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(KEY)!).quests).toHaveLength(1);
  });

  it('pushes local edits and applies live changes from another device', async () => {
    cloud.session = session;
    const user = userEvent.setup();
    render(<App />);
    await waitFor(() => expect(screen.getByTitle('Synced')).toBeInTheDocument());

    await user.click(screen.getAllByTitle('Log a session')[0]);
    await waitFor(() => expect(cloud.row?.data.completions).toHaveLength(1), { timeout: 2000 });

    const other = { ...cloud.row!.data, completions: [], updatedAt: Date.now() + 10_000 };
    act(() => cloud.remoteWrite(other, other.updatedAt));
    await waitFor(() => expect(JSON.parse(localStorage.getItem(KEY)!).completions).toHaveLength(0));
  });

  it('ignores a stale live update', async () => {
    cloud.session = session;
    render(<App />);
    await waitFor(() => expect(screen.getByTitle('Synced')).toBeInTheDocument());
    const before = localStorage.getItem(KEY);
    act(() => cloud.remoteWrite({ ...seedData(), quests: [], updatedAt: 1 }, 1));
    expect(localStorage.getItem(KEY)).toBe(before);
  });
});

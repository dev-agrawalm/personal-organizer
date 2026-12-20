import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

// Wednesday 10:00, mid-week so seeded quests (created "today") have real targets for daily ones.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 16, 10, 0));
});
afterEach(() => vi.useRealTimers());

const card = (name: string) => screen.getAllByText(name)[0].closest('.quest') as HTMLElement;

describe('App', () => {
  it('shows the quest board with seeded quests', () => {
    render(<App />);
    expect(screen.getByText(/quests? for today/)).toBeInTheDocument();
    expect(screen.getByText('Brush teeth')).toBeInTheDocument();
    expect(screen.getByText('Lv 1')).toBeInTheDocument();
  });

  it('logs a session, shows a toast and saves it', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(within(card('Brush teeth')).getByTitle('Log a session'));
    expect(screen.getByText(/\+11 XP · 1\/2/)).toBeInTheDocument();
    const saved = JSON.parse(localStorage.getItem('quest-scheduler:v1')!);
    expect(saved.completions).toHaveLength(1);
  });

  it('pops a reward when a quest goal is met, and undo removes the session', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(within(card('Shower')).getByTitle('Log a session'));
    expect(screen.getByText('QUEST GOAL COMPLETE')).toBeInTheDocument();
    await user.click(screen.getByText('Claim reward'));
    expect(screen.queryByText('QUEST GOAL COMPLETE')).not.toBeInTheDocument();
    await user.click(screen.getByText('undo'));
    expect(JSON.parse(localStorage.getItem('quest-scheduler:v1')!).completions).toHaveLength(0);
  });

  it('auto-plans the day without running past the end time', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Plan/ }));
    await user.click(screen.getByText('Auto-plan all'));
    const blocks = document.querySelectorAll('.block');
    expect(blocks.length).toBeGreaterThan(0);
    const times = [...document.querySelectorAll<HTMLInputElement>('.block .time')].map((i) => i.value);
    expect(times).toEqual([...times].sort());
    expect(times.every((t) => t >= '10:00' && t < '22:00')).toBe(true);
  });

  it('creates a new quest', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Quests/ }));
    await user.click(screen.getByText('+ New quest'));
    await user.type(screen.getByPlaceholderText(/Quest name/), 'Groceries');
    await user.click(screen.getByText('Save quest'));
    expect(screen.getByText('Groceries')).toBeInTheDocument();
  });
});

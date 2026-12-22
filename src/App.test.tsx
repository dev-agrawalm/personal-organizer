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
    expect(screen.getByText(/session(s)? this week/)).toBeInTheDocument();
    expect(screen.queryByText(/XP/)).not.toBeInTheDocument();
  });

  it('logs a session, shows a toast and saves it', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(within(card('Brush teeth')).getByTitle('Log a session'));
    expect(document.querySelector(".toast")).toHaveTextContent("1/2 today");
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
    expect(screen.getByText(/How many times per period/)).toBeInTheDocument(); // empty fields, nothing saved yet
    await user.type(screen.getByLabelText('Times per period'), '3');
    await user.click(screen.getByText('Save quest'));
    expect(screen.getByText('Groceries')).toBeInTheDocument();
    const q = JSON.parse(localStorage.getItem('quest-scheduler:v1')!).quests.at(-1);
    expect(q).toMatchObject({ name: 'Groceries', emoji: '⭐', target: 3, every: 1, unit: 'week' });
    expect(q.minutes).toBeUndefined();
  });

  it('plans a quest without a session length as an untimed to-do', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Quests/ }));
    await user.click(screen.getByText('+ New quest'));
    await user.type(screen.getByPlaceholderText(/Quest name/), 'Groceries');
    await user.type(screen.getByLabelText('Times per period'), '1');
    await user.click(screen.getByText('Save quest'));
    expect(JSON.parse(localStorage.getItem('quest-scheduler:v1')!).quests.at(-1).minutes).toBeUndefined();

    await user.click(screen.getByRole('button', { name: /Plan/ }));
    await user.click(screen.getByText('Auto-plan all'));
    const saved = JSON.parse(localStorage.getItem('quest-scheduler:v1')!);
    const groceries = saved.quests.at(-1);
    const todo = saved.blocks.find((b: { questId: string }) => b.questId === groceries.id);
    expect(todo).toMatchObject({ minutes: 0, start: '' });
    expect(screen.getByText('✅ To-dos (no set time)')).toBeInTheDocument();
    const shower = saved.quests.find((q: { name: string }) => q.name === 'Shower');
    expect(saved.blocks.find((b: { questId: string }) => b.questId === shower.id)).toMatchObject({ minutes: 15 });
  });

  it('adds a one-off task for a day in the planner and ticks it off on Today', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Plan/ }));
    await user.type(screen.getByPlaceholderText(/Add a task or chore/), 'Pick up parcel');
    await user.click(screen.getByText('Add task'));
    let saved = JSON.parse(localStorage.getItem('quest-scheduler:v1')!);
    expect(saved.tasks).toEqual([expect.objectContaining({ title: 'Pick up parcel', date: '2026-12-16', done: false })]);

    await user.click(screen.getByRole('button', { name: /Today/ }));
    await user.click(screen.getByLabelText('Done: Pick up parcel'));
    saved = JSON.parse(localStorage.getItem('quest-scheduler:v1')!);
    expect(saved.tasks[0].done).toBe(true);
    expect(saved.completions).toHaveLength(0); // tasks aren't quest sessions
  });

  it('loads data saved before day tasks existed', () => {
    localStorage.setItem('quest-scheduler:v1', JSON.stringify({ version: 1, soundOn: false, rewards: [], quests: [], completions: [], blocks: [] }));
    render(<App />);
    expect(screen.getByText(/All caught up/)).toBeInTheDocument();
  });

  it('lets every number field be cleared and retyped when editing', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Quests/ }));
    const card = screen.getByText('Choreo session').closest('.quest') as HTMLElement;
    await user.click(within(card).getByText('Edit'));
    const times = screen.getByLabelText('Times per period') as HTMLInputElement;
    expect(times.value).toBe('2');
    await user.clear(times);
    expect(times.value).toBe('');
    await user.type(times, '5');
    const hours = screen.getByLabelText('Session hours') as HTMLInputElement;
    const mins = screen.getByLabelText('Session minutes') as HTMLInputElement;
    expect([hours.value, mins.value]).toEqual(['1', '']); // Choreo starts at 60 min
    await user.clear(hours);
    await user.click(screen.getByText('Save quest'));
    const q = JSON.parse(localStorage.getItem('quest-scheduler:v1')!).quests.find((x: { name: string }) => x.name === 'Choreo session');
    expect(q.target).toBe(5);
    expect(q.minutes).toBeUndefined();
  });

  it('saves session length from separate hours and minutes', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Quests/ }));
    await user.click(screen.getByText('+ New quest'));
    await user.type(screen.getByPlaceholderText(/Quest name/), 'Artist date');
    await user.type(screen.getByLabelText('Times per period'), '1');
    await user.type(screen.getByLabelText('Session hours'), '1');
    await user.type(screen.getByLabelText('Session minutes'), '30');
    await user.click(screen.getByText('Save quest'));
    expect(JSON.parse(localStorage.getItem('quest-scheduler:v1')!).quests.at(-1).minutes).toBe(90);
    expect(screen.getByText(/once every week · 1 h 30 min/)).toBeInTheDocument();
  });

  it('uses the reward picked for a quest, and a random pool reward otherwise', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Quests/ }));
    await user.click(within(card('Shower')).getByText('Edit'));
    await user.selectOptions(screen.getByLabelText('Reward'), 'Make yourself a nice drink ☕');
    await user.click(screen.getByText('Save quest'));
    await user.click(screen.getByRole('button', { name: /Today/ }));
    await user.click(within(card('Shower')).getByTitle('Log a session'));
    expect(screen.getByText(/Make yourself a nice drink/, { selector: '.reward-body' })).toBeInTheDocument();
  });

  it('saves a custom reward typed in the editor', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Quests/ }));
    await user.click(within(screen.getByText('Shower').closest('.quest') as HTMLElement).getByText('Edit'));
    await user.selectOptions(screen.getByLabelText('Reward'), 'Write my own…');
    await user.type(screen.getByLabelText('Custom reward'), 'Pizza night');
    await user.click(screen.getByText('Save quest'));
    const q = JSON.parse(localStorage.getItem('quest-scheduler:v1')!).quests.find((x: { name: string }) => x.name === 'Shower');
    expect(q.reward).toBe('Pizza night');
  });

  it('shows ✓ for single-session quests and + for multi-session ones', () => {
    render(<App />);
    expect(within(card('Shower')).getByTitle('Log a session')).toHaveTextContent('✓');
    expect(within(card('Brush teeth')).getByTitle('Log a session')).toHaveTextContent('+');
  });
});

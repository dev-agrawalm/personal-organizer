import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { seedData } from './store';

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
    expect(screen.getByText('⚔️ Active quests')).toBeInTheDocument();
    expect(screen.getByText('Brush teeth')).toBeInTheDocument();
    expect(screen.queryByText(/quests? for today|session(s)? this week/)).not.toBeInTheDocument();
    expect(screen.queryByText(/XP/)).not.toBeInTheDocument();
  });

  it('logs a session, shows a toast and saves it', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(within(card('Brush teeth')).getByTitle('Log a session'));
    expect(document.querySelector(".toast")).toHaveTextContent("1/2 today");
    const saved = JSON.parse(localStorage.getItem('quest-scheduler:v1')!);
    expect(saved.completions).toHaveLength(1);
    await user.click(screen.getByText('Undo'));
    expect(JSON.parse(localStorage.getItem('quest-scheduler:v1')!).completions).toHaveLength(0);
  });

  it('shows the reward in-app when a quest goal is met, with no popup', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(within(card('Shower')).getByTitle('Log a session'));
    expect(screen.getByText(/Shower goal met! 🎁/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('🏆 Completed quests')).toBeInTheDocument();
    expect(within(card('Shower')).queryByTitle('Log a session')).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('quest-scheduler:v1')!).completions).toHaveLength(1);
    // Mark incomplete takes the session back and the quest is active again.
    await user.click(within(card('Shower')).getByTitle('Mark incomplete'));
    expect(JSON.parse(localStorage.getItem('quest-scheduler:v1')!).completions).toHaveLength(0);
    expect(within(card('Shower')).getByTitle('Log a session')).toBeInTheDocument();
  });

  it('can undo a goal reached by mistake', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(within(card('Shower')).getByTitle('Log a session'));
    await user.click(screen.getByText('Undo'));
    expect(JSON.parse(localStorage.getItem('quest-scheduler:v1')!).completions).toHaveLength(0);
  });

  it('creates a new quest', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Config/ }));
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

  it('loads data saved before day tasks existed', () => {
    localStorage.setItem('quest-scheduler:v1', JSON.stringify({ version: 1, soundOn: false, rewards: [], quests: [], completions: [], blocks: [] }));
    render(<App />);
    expect(screen.getByText(/Nothing left for today/)).toBeInTheDocument();
  });

  it('lets every number field be cleared and retyped when editing', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Config/ }));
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
    await user.click(screen.getByRole('button', { name: /Config/ }));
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
    await user.click(screen.getByRole('button', { name: /Config/ }));
    await user.click(within(card('Shower')).getByText('Edit'));
    await user.selectOptions(screen.getByLabelText('Reward'), 'Make yourself a nice drink ☕');
    await user.click(screen.getByText('Save quest'));
    const saved = JSON.parse(localStorage.getItem('quest-scheduler:v1')!);
    expect(saved.quests.find((q: { name: string }) => q.name === 'Shower').reward).toBe('Make yourself a nice drink ☕');
    await user.click(screen.getByRole('button', { name: /Quests$/ }));
    await user.click(within(card('Shower')).getByTitle('Log a session'));
    expect(screen.getByText(/goal met! 🎁 Make yourself a nice drink ☕/)).toBeInTheDocument();
  });

  it('resets a quest period to start on a chosen date', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Config/ }));
    await user.click(within(card('Shower')).getByText('Reset period'));
    const date = within(card('Shower')).getByLabelText('Period start');
    await user.clear(date);
    await user.type(date, '2026-12-01');
    await user.click(within(card('Shower')).getByText('Start period'));
    const saved = JSON.parse(localStorage.getItem('quest-scheduler:v1')!);
    expect(saved.quests.find((q: { name: string }) => q.name === 'Shower').periodStart).toBe('2026-12-01');
    expect(within(card('Shower')).queryByLabelText('Period start')).not.toBeInTheDocument();
  });

  it('saves a custom reward typed in the editor', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Config/ }));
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

  it('shows day tasks only on the Plan page and ticks them off there', async () => {
    const user = userEvent.setup();
    const d = { ...seedData(), tasks: [{ id: 't1', date: '2026-12-16', title: 'Pick up parcel', done: false }] };
    localStorage.setItem('quest-scheduler:v1', JSON.stringify(d));
    render(<App />);
    expect(screen.queryByText('Pick up parcel')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Plan/ }));
    await user.click(screen.getByTitle('Done: Pick up parcel'));
    const saved = JSON.parse(localStorage.getItem('quest-scheduler:v1')!);
    expect(saved.tasks[0].done).toBe(true);
    expect(saved.completions).toHaveLength(0);
  });

  it('the calendar button toggles a quest in and out of today’s plan', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(within(card('Shower')).getByTitle("Add to today's plan"));
    expect(JSON.parse(localStorage.getItem('quest-scheduler:v1')!).blocks).toHaveLength(1);
    await user.click(within(card('Shower')).getByTitle("Remove from today's plan"));
    expect(JSON.parse(localStorage.getItem('quest-scheduler:v1')!).blocks).toHaveLength(0);
    await user.click(within(card('Shower')).getByTitle("Add to today's plan"));
    expect(JSON.parse(localStorage.getItem('quest-scheduler:v1')!).blocks).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: /Plan/ }));
    expect(screen.getByText('Wednesday, December 16')).toBeInTheDocument();
    await user.click(screen.getByTitle('Done: Shower'));
    const after = JSON.parse(localStorage.getItem('quest-scheduler:v1')!);
    expect(after.completions).toHaveLength(1);
    expect(after.blocks[0].done).toBe(true);
  });

  it('adds one-off tasks for today and a future date on the Plan page', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Plan/ }));
    await user.click(screen.getByText('+ Add task'));
    await user.type(screen.getByLabelText('Task'), 'Laundry');
    await user.click(screen.getByText('Add task'));
    expect(screen.getByText('Laundry')).toBeInTheDocument();

    await user.click(screen.getByText('+ Add task'));
    await user.type(screen.getByLabelText('Task'), 'Dentist');
    const date = screen.getByLabelText('Date') as HTMLInputElement;
    await user.clear(date);
    await user.type(date, '2026-12-19');
    await user.click(screen.getByText('Add task'));
    expect(screen.getByText('📅 Upcoming')).toBeInTheDocument();
    expect(screen.getByText('Saturday, December 19')).toBeInTheDocument();

    const tasks = JSON.parse(localStorage.getItem('quest-scheduler:v1')!).tasks;
    expect(tasks).toEqual([
      expect.objectContaining({ title: 'Laundry', date: '2026-12-16' }),
      expect.objectContaining({ title: 'Dentist', date: '2026-12-19' }),
    ]);
  });
});

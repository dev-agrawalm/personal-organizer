import { useState } from 'react';
import type { Actions } from '../App';
import type { AppData, DayTask, PlanBlock } from '../types';
import { fmtMinutes, parseYmd, uid, ymd } from '../logic';

const longDate = (s: string) => parseYmd(s).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

/** A simple plan: today's planned quests and one-off tasks, plus upcoming tasks. */
export function Plan({ data, actions }: { data: AppData; actions: Actions }) {
  const today = ymd(new Date());
  const [adding, setAdding] = useState(false);
  const qById = new Map(data.quests.map((q) => [q.id, q]));
  const tasks = data.tasks ?? [];

  const todayBlocks = data.blocks.filter((b) => b.date === today);
  const todayTasks = tasks.filter((t) => t.date === today).sort(byTime);
  const upcoming = tasks.filter((t) => t.date > today).sort((a, b) => a.date.localeCompare(b.date) || byTime(a, b));
  const upcomingDates = [...new Set(upcoming.map((t) => t.date))];

  const removeBlock = (id: string) => actions.update((d) => ({ ...d, blocks: d.blocks.filter((b) => b.id !== id) }));
  const removeTask = (id: string) => actions.update((d) => ({ ...d, tasks: (d.tasks ?? []).filter((t) => t.id !== id) }));
  const undoBlock = (b: PlanBlock) => {
    const c = data.completions.find((x) => x.blockId === b.id);
    if (c) actions.undoCompletion(c.id);
    else actions.update((d) => ({ ...d, blocks: d.blocks.map((x) => (x.id === b.id ? { ...x, done: false } : x)) }));
  };

  return (
    <div className="view">
      <section className="hero card">
        <div className="kicker">Today's plan</div>
        <h1>{longDate(today)}</h1>
      </section>

      <section>
        {todayBlocks.length === 0 && todayTasks.length === 0 && (
          <p className="muted empty">Nothing planned yet. Tap 🗓️ on a quest in Quests, or add a task below.</p>
        )}
        <div className="plan-list">
          {todayBlocks.map((b) => {
            const q = qById.get(b.questId);
            if (!q) return null;
            return (
              <PlanRow
                key={b.id}
                icon={q.emoji}
                title={q.name}
                meta={[b.start, b.minutes ? fmtMinutes(b.minutes) : ''].filter(Boolean).join(' · ') || 'Quest'}
                done={b.done}
                cat={q.category}
                onDone={() => actions.complete(q.id, { blockId: b.id })}
                onUndo={() => undoBlock(b)}
                onRemove={() => removeBlock(b.id)}
              />
            );
          })}
          {todayTasks.map((t) => (
            <PlanRow
              key={t.id}
              icon="📝"
              title={t.title}
              meta={t.start ? `Task · ${t.start}` : 'Task'}
              done={t.done}
              onDone={() => actions.toggleTask(t.id)}
              onUndo={() => actions.toggleTask(t.id)}
              onRemove={() => removeTask(t.id)}
            />
          ))}
        </div>
      </section>

      {adding ? (
        <AddTask today={today} onCancel={() => setAdding(false)} onAdd={(t) => {
          actions.update((d) => ({ ...d, tasks: [...(d.tasks ?? []), t] }));
          setAdding(false);
        }} />
      ) : (
        <button className="btn primary add-task" onClick={() => setAdding(true)}>
          + Add task
        </button>
      )}

      {upcomingDates.length > 0 && (
        <section>
          <h3 className="section-title">📅 Upcoming</h3>
          {upcomingDates.map((date) => (
            <div key={date} className="upcoming">
              <div className="kicker">{longDate(date)}</div>
              <div className="plan-list">
                {upcoming
                  .filter((t) => t.date === date)
                  .map((t) => (
                    <PlanRow key={t.id} icon="📝" title={t.title} meta={t.start ? `Task · ${t.start}` : 'Task'} done={t.done} onRemove={() => removeTask(t.id)} />
                  ))}
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

const byTime = (a: DayTask, b: DayTask) => (a.start || '99').localeCompare(b.start || '99');

function PlanRow(p: {
  icon: string;
  title: string;
  meta: string;
  done: boolean;
  cat?: string;
  onDone?: () => void;
  onUndo?: () => void;
  onRemove: () => void;
}) {
  return (
    <div className={`card plan-row ${p.cat ? `cat-${p.cat}` : ''} ${p.done ? 'done' : ''}`}>
      <div className="quest-emoji">{p.icon}</div>
      <div className="quest-main">
        <div className="quest-name">{p.title}</div>
        <div className="muted small">{p.meta}</div>
      </div>
      {p.done ? (
        p.onUndo && (
          <button className="link" onClick={p.onUndo}>
            undo
          </button>
        )
      ) : (
        p.onDone && (
          <button className="btn primary" title={`Done: ${p.title}`} onClick={p.onDone}>
            ✓
          </button>
        )
      )}
      <button className="btn ghost" title={`Remove ${p.title}`} onClick={p.onRemove}>
        ✕
      </button>
    </div>
  );
}

function AddTask({ today, onAdd, onCancel }: { today: string; onAdd: (t: DayTask) => void; onCancel: () => void }) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(today);
  const [start, setStart] = useState('');
  return (
    <form
      className="card form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim() || !date) return;
        onAdd({ id: uid(), date, title: title.trim(), done: false, ...(start ? { start } : {}) });
      }}
    >
      <input autoFocus placeholder="Task, e.g. Pick up parcel" aria-label="Task" value={title} onChange={(e) => setTitle(e.target.value)} />
      <div className="row wrap">
        <label>
          Date <input type="date" min={today} aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          Time <input type="time" aria-label="Time" value={start} onChange={(e) => setStart(e.target.value)} />
          <span className="muted small">(optional)</span>
        </label>
      </div>
      <div className="row end">
        <button type="button" className="btn ghost" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn primary" disabled={!title.trim()}>
          Add task
        </button>
      </div>
    </form>
  );
}

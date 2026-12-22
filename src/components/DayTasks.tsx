import { useState } from 'react';
import type { Actions } from '../App';
import type { AppData } from '../types';
import { uid } from '../logic';

/** One-off tasks and chores for a single day, separate from repeating quests. */
export function DayTasks({ data, actions, date, editable = true }: { data: AppData; actions: Actions; date: string; editable?: boolean }) {
  const [title, setTitle] = useState('');
  const [start, setStart] = useState('');
  const tasks = (data.tasks ?? [])
    .filter((t) => t.date === date)
    .sort((a, b) => (a.start || '99').localeCompare(b.start || '99'));

  if (!editable && tasks.length === 0) return null;

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const t = { id: uid(), date, title: title.trim(), done: false, ...(start ? { start } : {}) };
    actions.update((d) => ({ ...d, tasks: [...(d.tasks ?? []), t] }));
    setTitle('');
    setStart('');
  };
  const remove = (id: string) => actions.update((d) => ({ ...d, tasks: (d.tasks ?? []).filter((t) => t.id !== id) }));

  return (
    <section className={editable ? 'card' : ''}>
      <h3 className="section-title">📝 Tasks for {editable ? 'this day' : 'today'}</h3>
      {tasks.length > 0 && (
        <ul className="tasks">
          {tasks.map((t) => (
            <li key={t.id} className={t.done ? 'done' : ''}>
              <label>
                <input type="checkbox" checked={t.done} onChange={() => actions.toggleTask(t.id)} aria-label={`Done: ${t.title}`} />
                {t.start && <b className="task-time">{t.start}</b>}
                <span>{t.title}</span>
              </label>
              {editable && (
                <button className="link" onClick={() => remove(t.id)} aria-label={`Remove ${t.title}`}>
                  remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {editable && (
        <form className="task-form" onSubmit={add}>
          <input placeholder="Add a task or chore, e.g. Pick up parcel" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="row">
            <label className="muted small">
              at <input type="time" value={start} onChange={(e) => setStart(e.target.value)} aria-label="Time (optional)" />
              (optional)
            </label>
            <button className="btn primary" disabled={!title.trim()}>
              Add task
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

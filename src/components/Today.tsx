import { useState } from 'react';
import type { Actions } from '../App';
import type { AppData } from '../types';
import { allStatuses, blockMinutesFor, uid, ymd } from '../logic';
import { QuestCard } from './QuestCard';
import { DayTasks } from './DayTasks';

function nextHalfHour() {
  const d = new Date();
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function Today({ data, actions, goPlan }: { data: AppData; actions: Actions; goPlan: () => void }) {
  const [showCleared, setShowCleared] = useState(false);
  const now = new Date();
  const today = ymd(now);
  const statuses = allStatuses(data, now);

  const due = statuses.filter((s) => !s.complete && s.neededToday > 0);
  const optional = statuses.filter((s) => !s.complete && s.neededToday === 0);
  const cleared = statuses.filter((s) => s.complete);

  const blocks = data.blocks.filter((b) => b.date === today).sort((a, b) => a.start.localeCompare(b.start));
  const qById = new Map(data.quests.map((q) => [q.id, q]));
  const todaysLog = data.completions
    .filter((c) => ymd(new Date(c.at)) === today)
    .sort((a, b) => b.at.localeCompare(a.at));

  const dueSessions = due.reduce((n, s) => n + s.neededToday, 0);

  const plan = (questId: string) => {
    actions.update((d) => ({
      ...d,
      blocks: [...d.blocks, { id: uid(), date: today, start: nextHalfHour(), questId, minutes: blockMinutesFor(qById.get(questId)), done: false }],
    }));
  };

  return (
    <div className="view">
      <section className="hero card">
        <div>
          <div className="kicker">{now.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</div>
          <h1>
            {due.length === 0 ? 'All caught up ✨' : `${due.length} quest${due.length > 1 ? 's' : ''} for today`}
          </h1>
          {due.length > 0 && (
            <p className="muted">
              {dueSessions} session{dueSessions > 1 ? 's' : ''} keep{dueSessions > 1 ? '' : 's'} every quest on pace.
            </p>
          )}
        </div>
      </section>

      {blocks.length > 0 && (
        <section>
          <h3 className="section-title">
            Today's plan <button className="link" onClick={goPlan}>edit</button>
          </h3>
          <div className="timeline-mini">
            {blocks.map((b) => {
              const q = qById.get(b.questId);
              if (!q) return null;
              return (
                <button
                  key={b.id}
                  className={`chip ${b.done ? 'done' : ''}`}
                  disabled={b.done}
                  onClick={() => actions.complete(q.id, { blockId: b.id })}
                  title={b.done ? 'Done' : 'Tap to complete'}
                >
                  <b>{b.minutes > 0 ? b.start : '☐'}</b> {q.emoji} {q.name} {b.done && '✓'}
                </button>
              );
            })}
          </div>
        </section>
      )}

      <DayTasks data={data} actions={actions} date={today} editable={false} />

      <section>
        <h3 className="section-title">⚔️ Active quests</h3>
        {due.length === 0 && <p className="muted empty">Nothing needed to stay on pace today. Pick a bonus quest below or rest up.</p>}
        {due.map((s) => (
          <QuestCard key={s.quest.id} s={s} onDone={() => actions.complete(s.quest.id)} onPlan={() => plan(s.quest.id)} />
        ))}
      </section>

      {optional.length > 0 && (
        <section>
          <h3 className="section-title">🌱 Bonus (you're ahead of pace)</h3>
          {optional.map((s) => (
            <QuestCard key={s.quest.id} s={s} dim onDone={() => actions.complete(s.quest.id)} onPlan={() => plan(s.quest.id)} />
          ))}
        </section>
      )}

      {cleared.length > 0 && (
        <section>
          <h3 className="section-title">
            🏆 Cleared ({cleared.length}){' '}
            <button className="link" onClick={() => setShowCleared(!showCleared)}>
              {showCleared ? 'hide' : 'show'}
            </button>
          </h3>
          {showCleared &&
            cleared.map((s) => <QuestCard key={s.quest.id} s={s} dim onDone={() => actions.complete(s.quest.id)} />)}
        </section>
      )}

      {todaysLog.length > 0 && (
        <section>
          <h3 className="section-title">📖 Today's log</h3>
          <ul className="log">
            {todaysLog.map((c) => {
              const q = qById.get(c.questId);
              return (
                <li key={c.id}>
                  <span>
                    {new Date(c.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · {q?.emoji} {q?.name ?? 'Deleted quest'}
                  </span>
                  <button className="link" onClick={() => actions.undoCompletion(c.id)}>
                    undo
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

export function fmtMinutes(m: number) {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

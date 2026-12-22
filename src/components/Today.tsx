import { useState } from 'react';
import type { Actions } from '../App';
import type { AppData } from '../types';
import { allStatuses, ymd } from '../logic';
import { QuestCard } from './QuestCard';
import { DayTasks } from './DayTasks';

export function Today({ data, actions }: { data: AppData; actions: Actions }) {
  const [showCleared, setShowCleared] = useState(false);
  const now = new Date();
  const today = ymd(now);
  const statuses = allStatuses(data, now);

  const due = statuses.filter((s) => !s.complete && s.neededToday > 0);
  const optional = statuses.filter((s) => !s.complete && s.neededToday === 0);
  const cleared = statuses.filter((s) => s.complete);

  const qById = new Map(data.quests.map((q) => [q.id, q]));
  const todaysLog = data.completions
    .filter((c) => ymd(new Date(c.at)) === today)
    .sort((a, b) => b.at.localeCompare(a.at));

  const dueSessions = due.reduce((n, s) => n + s.neededToday, 0);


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


      <DayTasks data={data} actions={actions} date={today} editable={false} />

      <section>
        <h3 className="section-title">⚔️ Active quests</h3>
        {due.length === 0 && <p className="muted empty">Nothing needed to stay on pace today. Pick a bonus quest below or rest up.</p>}
        {due.map((s) => (
          <QuestCard key={s.quest.id} s={s} onDone={() => actions.complete(s.quest.id)} />
        ))}
      </section>

      {optional.length > 0 && (
        <section>
          <h3 className="section-title">🌱 Bonus (you're ahead of pace)</h3>
          {optional.map((s) => (
            <QuestCard key={s.quest.id} s={s} dim onDone={() => actions.complete(s.quest.id)} />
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

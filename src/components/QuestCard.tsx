import type { QuestStatus } from '../logic';
import { daysUntil, fmtMinutes, periodLabel } from '../logic';

export function Pips({ done, target }: { done: number; target: number }) {
  if (target > 10) {
    return (
      <div className="bar">
        <div style={{ width: `${Math.min(100, (done / target) * 100)}%` }} />
      </div>
    );
  }
  return (
    <div className="pips">
      {Array.from({ length: target }, (_, i) => (
        <span key={i} className={i < done ? 'on' : ''} />
      ))}
    </div>
  );
}

export function QuestCard({
  s,
  onDone,
  onPlan,
  onUndo,
  planned,
  dim,
}: {
  s: QuestStatus;
  /** Omitted for completed quests: they get no log button. */
  onDone?: () => void;
  onPlan?: () => void;
  /** Completed quests: takes back the latest session ("Mark incomplete"). */
  onUndo?: () => void;
  planned?: boolean;
  dim?: boolean;
}) {
  const q = s.quest;
  return (
    <div className={`card quest cat-${q.category} ${dim ? 'dim' : ''} ${s.complete ? 'complete' : ''}`}>
      <div className="quest-emoji">{q.emoji}</div>
      <div className="quest-main">
        <div className="quest-name">{q.name}</div>
        <div className="quest-line">
          {s.target === 0 ? (
            <>
              {s.done} done · <span className="muted">new quest, full goal starts next {q.unit}</span>
            </>
          ) : (
            <>
              {s.done}/{s.target} {periodLabel(q)}
            </>
          )}
          {q.unit !== 'day' && !s.complete && s.target > 0 && <span className="muted"> · {daysUntil(s.periodEnd, new Date())}</span>}
        </div>
        <Pips done={s.done} target={s.target} />
        <div className="quest-meta">
          {q.minutes ? `⏱ ${fmtMinutes(q.minutes)}` : ''}
          {q.minutes && q.goal ? ' · ' : ''}
          {q.goal && <>🎯 {q.goal}</>}
        </div>
      </div>
      <div className="quest-actions">
        {onUndo && (
          <button className="btn ghost" onClick={onUndo} title="Mark incomplete">
            ↺
          </button>
        )}
        {onDone && (
          <button className="btn primary" onClick={onDone} title="Log a session">
            {q.target === 1 ? '✓' : '+'}
          </button>
        )}
        {onPlan && (
          <button
            className={`btn ghost ${planned ? 'planned' : ''}`}
            onClick={onPlan}
            aria-pressed={planned}
            title={planned ? "Remove from today's plan" : "Add to today's plan"}
          >
            🗓️
          </button>
        )}
      </div>
    </div>
  );
}

import { useState } from 'react';
import type { Actions } from '../App';
import type { AppData, PlanBlock } from '../types';
import { allStatuses, blockMinutesFor, parseYmd, uid, ymd } from '../logic';
import { fmtMinutes } from './Today';
import { DayTasks } from './DayTasks';

const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
const toTime = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export function Planner({ data, actions }: { data: AppData; actions: Actions }) {
  const [date, setDate] = useState(ymd(new Date()));
  const [startAt, setStartAt] = useState('09:00');
  const [gap, setGap] = useState(15);
  const [endAt, setEndAt] = useState('22:00');
  const [note, setNote] = useState('');
  const day = parseYmd(date);
  const todayStr = ymd(new Date());
  const isPast = date < todayStr;
  const canComplete = date <= todayStr;

  const qById = new Map(data.quests.map((q) => [q.id, q]));
  const dayBlocks = data.blocks.filter((b) => b.date === date);
  const blocks = dayBlocks.filter((b) => b.minutes > 0).sort((a, b) => a.start.localeCompare(b.start));
  const todos = dayBlocks.filter((b) => b.minutes === 0);
  const plannedCount = (qid: string) => dayBlocks.filter((b) => b.questId === qid && !b.done).length;

  const statuses = allStatuses(data, date === todayStr ? new Date() : day);
  const suggestions = statuses
    .map((s) => ({ s, left: s.neededToday - plannedCount(s.quest.id) }))
    .filter((x) => x.left > 0 && !x.s.complete);

  const shift = (n: number) => {
    const d = parseYmd(date);
    d.setDate(d.getDate() + n);
    setDate(ymd(d));
  };

  const endOfPlan = () => {
    if (!blocks.length) return toMin(startAt);
    const last = blocks[blocks.length - 1];
    return Math.max(toMin(startAt), toMin(last.start) + last.minutes + gap);
  };

  const addBlock = (questId: string, start?: string) => {
    const q = qById.get(questId);
    if (!q) return;
    const minutes = blockMinutesFor(q);
    const b: PlanBlock = { id: uid(), date, start: minutes ? (start ?? toTime(endOfPlan())) : '', questId, minutes, done: false };
    actions.update((d) => ({ ...d, blocks: [...d.blocks, b] }));
  };

  const autoPlan = () => {
    let t = endOfPlan();
    if (date === todayStr) {
      const n = new Date();
      t = Math.max(t, Math.ceil((n.getHours() * 60 + n.getMinutes()) / 15) * 15);
    }
    const stop = toMin(endAt);
    const add: PlanBlock[] = [];
    const skipped: string[] = [];
    for (const { s, left } of suggestions) {
      for (let i = 0; i < left; i++) {
        const len = blockMinutesFor(s.quest);
        if (!len) {
          add.push({ id: uid(), date, start: '', questId: s.quest.id, minutes: 0, done: false });
          continue;
        }
        if (t + len > stop) {
          skipped.push(s.quest.name);
          continue;
        }
        add.push({ id: uid(), date, start: toTime(t), questId: s.quest.id, minutes: len, done: false });
        t += len + gap;
      }
    }
    actions.update((d) => ({ ...d, blocks: [...d.blocks, ...add] }));
    setNote(skipped.length ? `Didn't fit before ${endAt}: ${[...new Set(skipped)].join(', ')}` : '');
  };

  const patch = (id: string, p: Partial<PlanBlock>) =>
    actions.update((d) => ({ ...d, blocks: d.blocks.map((b) => (b.id === id ? { ...b, ...p } : b)) }));
  const remove = (id: string) => actions.update((d) => ({ ...d, blocks: d.blocks.filter((b) => b.id !== id) }));
  const clearDay = () => actions.update((d) => ({ ...d, blocks: d.blocks.filter((b) => b.date !== date || b.done) }));
  const completeBlock = (b: PlanBlock) => {
    const at = date === todayStr ? new Date() : new Date(`${date}T${b.start || '12:00'}`);
    actions.complete(b.questId, { blockId: b.id, at });
  };

  const undo = (b: PlanBlock) => {
    const c = data.completions.find((x) => x.blockId === b.id);
    if (c) actions.undoCompletion(c.id);
    else patch(b.id, { done: false });
  };

  const total = blocks.reduce((m, b) => m + b.minutes, 0);

  return (
    <div className="view">
      <div className="datebar card">
        <button className="btn ghost" onClick={() => shift(-1)}>‹</button>
        <div className="datebar-mid">
          <div className="kicker">{date === todayStr ? 'Today' : isPast ? 'Past' : 'Upcoming'}</div>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </div>
        <button className="btn ghost" onClick={() => shift(1)}>›</button>
      </div>

      {!isPast && (
        <section className="card">
          <h3 className="section-title">✨ Suggested for this day</h3>
          {suggestions.length === 0 ? (
            <p className="muted">Everything on pace is already planned.</p>
          ) : (
            <>
              <div className="chips">
                {suggestions.map(({ s, left }) => (
                  <button key={s.quest.id} className="chip add" onClick={() => addBlock(s.quest.id)}>
                    + {s.quest.emoji} {s.quest.name}
                    {left > 1 && ` ×${left}`}
                  </button>
                ))}
              </div>
              <div className="autoplan">
                <label>
                  Start <input type="time" value={startAt} onChange={(e) => setStartAt(e.target.value)} />
                </label>
                <label>
                  End <input type="time" value={endAt} onChange={(e) => setEndAt(e.target.value)} />
                </label>
                <label>
                  Break{' '}
                  <select value={gap} onChange={(e) => setGap(Number(e.target.value))}>
                    {[0, 5, 10, 15, 30].map((g) => (
                      <option key={g} value={g}>
                        {g} min
                      </option>
                    ))}
                  </select>
                </label>
                <button className="btn primary" onClick={autoPlan}>
                  Auto-plan all
                </button>
              </div>
              {note && <p className="muted small">{note}</p>}
            </>
          )}
        </section>
      )}

      <DayTasks data={data} actions={actions} date={date} />

      <section>
        <h3 className="section-title">
          🗓️ Schedule {blocks.length > 0 && <span className="muted">· {fmtMinutes(total)}</span>}
          {dayBlocks.some((b) => !b.done) && (
            <button className="link" onClick={clearDay}>
              clear
            </button>
          )}
        </h3>
        {dayBlocks.length === 0 && <p className="muted empty">No blocks yet. Tap a suggestion or add any quest below.</p>}
        <div className="timeline">
          {blocks.map((b) => {
            const q = qById.get(b.questId);
            if (!q) return null;
            return (
              <div key={b.id} className={`block card cat-${q.category} ${b.done ? 'done' : ''}`}>
                <input
                  className="time"
                  type="time"
                  value={b.start}
                  disabled={b.done}
                  onChange={(e) => e.target.value && patch(b.id, { start: e.target.value })}
                />
                <div className="block-main">
                  <div className="quest-name">
                    {q.emoji} {q.name}
                  </div>
                  <div className="muted small">
                    until {toTime(toMin(b.start) + b.minutes)} ·{' '}
                    <select
                      value={b.minutes}
                      disabled={b.done}
                      onChange={(e) => patch(b.id, { minutes: Number(e.target.value) })}
                    >
                      {[...new Set([5, 10, 15, 20, 30, 45, 60, 90, 120, b.minutes])]
                        .sort((x, y) => x - y)
                        .map((m) => (
                          <option key={m} value={m}>
                            {m} min
                          </option>
                        ))}
                    </select>
                  </div>
                </div>
                {b.done ? (
                  <button className="link" onClick={() => undo(b)}>
                    undo
                  </button>
                ) : (
                  <>
                    {canComplete && (
                      <button
                        className="btn primary"
                        title="Complete"
                        onClick={() => completeBlock(b)}
                      >
                        ✓
                      </button>
                    )}
                    <button className="btn ghost" title="Remove" onClick={() => remove(b.id)}>
                      ✕
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {todos.length > 0 && (
        <section>
          <h3 className="section-title">✅ To-dos (no set time)</h3>
          <div className="timeline">
            {todos.map((b) => {
              const q = qById.get(b.questId);
              if (!q) return null;
              return (
                <div key={b.id} className={`block card cat-${q.category} ${b.done ? 'done' : ''}`}>
                  <div className="block-main">
                    <div className="quest-name">
                      {q.emoji} {q.name}
                    </div>
                  </div>
                  {b.done ? (
                    <button className="link" onClick={() => undo(b)}>
                      undo
                    </button>
                  ) : (
                    <>
                      {canComplete && (
                        <button className="btn primary" title="Complete" onClick={() => completeBlock(b)}>
                          ✓
                        </button>
                      )}
                      <button className="btn ghost" title="Remove" onClick={() => remove(b.id)}>
                        ✕
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="card">
        <h3 className="section-title">➕ Add any quest</h3>
        <AddAny data={data} onAdd={addBlock} defaultStart={toTime(endOfPlan())} />
      </section>
    </div>
  );
}

function AddAny({ data, onAdd, defaultStart }: { data: AppData; onAdd: (qid: string, start: string) => void; defaultStart: string }) {
  const active = data.quests.filter((q) => q.active);
  const [qid, setQid] = useState(active[0]?.id ?? '');
  const [start, setStart] = useState('');
  return (
    <div className="row">
      <select value={qid} onChange={(e) => setQid(e.target.value)}>
        {active.map((q) => (
          <option key={q.id} value={q.id}>
            {q.emoji} {q.name}
          </option>
        ))}
      </select>
      {active.find((q) => q.id === qid)?.minutes ? (
        <input type="time" value={start || defaultStart} onChange={(e) => setStart(e.target.value)} />
      ) : (
        <span className="muted small">to-do</span>
      )}
      <button
        className="btn primary"
        disabled={!qid}
        onClick={() => {
          onAdd(qid, start || defaultStart);
          setStart('');
        }}
      >
        Add
      </button>
    </div>
  );
}

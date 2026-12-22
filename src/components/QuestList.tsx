import { useRef, useState } from 'react';
import type { Actions } from '../App';
import type { AppData, Category, PeriodUnit, Quest } from '../types';
import { fmtMinutes, frequencyLabel, questStatus, uid, ymd } from '../logic';
import { Pips } from './QuestCard';
import type { Sync } from '../store';
import { Account } from './Account';

const CATS: [Category, string][] = [
  ['body', '💪 Body'],
  ['art', '🎨 Creative'],
  ['mind', '🧠 Mind'],
  ['home', '🏠 Home & errands'],
  ['selfcare', '🫧 Self-care'],
  ['misc', '✨ Misc'],
];

const blank = (): Quest => ({
  id: uid(),
  name: '',
  emoji: '⭐',
  category: 'misc',
  target: 1,
  every: 1,
  unit: 'week',
  goal: '',
  reward: '',
  active: true,
  createdAt: ymd(new Date()),
});

export function QuestList({ data, actions, sync }: { data: AppData; actions: Actions; sync: Sync }) {
  const [editing, setEditing] = useState<Quest | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [resetting, setResetting] = useState<{ id: string; date: string } | null>(null);
  const now = new Date();

  const save = (q: Quest) => {
    actions.update((d) => ({
      ...d,
      quests: d.quests.some((x) => x.id === q.id) ? d.quests.map((x) => (x.id === q.id ? q : x)) : [...d.quests, q],
    }));
    setEditing(null);
  };
  const del = (id: string) => {
    actions.update((d) => ({
      ...d,
      quests: d.quests.filter((q) => q.id !== id),
      blocks: d.blocks.filter((b) => b.questId !== id),
    }));
    setConfirmDel(null);
  };
  const toggle = (q: Quest) => save({ ...q, active: !q.active });

  return (
    <div className="view">
      <div className="row between">
        <h2>⚙️ Config</h2>
        <button className="btn primary" onClick={() => setEditing(blank())}>
          + New quest
        </button>
      </div>

      {editing && (
        <QuestForm
          key={editing.id}
          q={editing}
          isNew={!data.quests.some((x) => x.id === editing.id)}
          rewardPool={data.rewards}
          onSave={save}
          onCancel={() => setEditing(null)}
        />
      )}

      {CATS.map(([cat, label]) => {
        const qs = data.quests.filter((q) => q.category === cat);
        if (!qs.length) return null;
        return (
          <section key={cat}>
            <h3 className="section-title">{label}</h3>
            {qs.map((q) => {
              const s = questStatus(q, data.completions, now);
              return (
                <div key={q.id} className={`card quest cat-${q.category} ${q.active ? '' : 'dim'}`}>
                  <div className="quest-emoji">{q.emoji}</div>
                  <div className="quest-main">
                    <div className="quest-name">
                      {q.name} {!q.active && <span className="tag">paused</span>}
                    </div>
                    <div className="quest-line">
                      {frequencyLabel(q)}
                      {q.minutes ? ` · ${fmtMinutes(q.minutes)}` : ''}
                    </div>
                    {q.active && <Pips done={s.done} target={s.target} />}
                    {q.goal && <div className="quest-meta">🎯 {q.goal}</div>}
                    {q.reward && <div className="quest-meta">🎁 {q.reward}</div>}
                    <div className="quest-meta">
                      📆 This period: {shortDate(s.periodStart)} – {shortDate(new Date(s.periodEnd.getTime() - 86_400_000))}
                    </div>
                    {resetting?.id === q.id && (
                      <form
                        className="row wrap reset-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!resetting.date) return;
                          save({ ...q, periodStart: resetting.date });
                          setResetting(null);
                        }}
                      >
                        <label>
                          New period starts
                          <input
                            type="date"
                            aria-label="Period start"
                            value={resetting.date}
                            onChange={(e) => setResetting({ id: q.id, date: e.target.value })}
                          />
                        </label>
                        <button className="btn primary">Start period</button>
                        <button type="button" className="btn ghost" onClick={() => setResetting(null)}>
                          Cancel
                        </button>
                      </form>
                    )}
                  </div>
                  <div className="quest-actions col">
                    <button className="btn ghost" onClick={() => setEditing(q)}>
                      Edit
                    </button>
                    <button className="btn ghost" onClick={() => toggle(q)}>
                      {q.active ? 'Pause' : 'Resume'}
                    </button>
                    <button className="btn ghost" onClick={() => setResetting({ id: q.id, date: ymd(now) })}>
                      Reset period
                    </button>
                    {confirmDel === q.id ? (
                      <button className="btn danger" onClick={() => del(q.id)}>
                        Sure?
                      </button>
                    ) : (
                      <button className="btn ghost" onClick={() => setConfirmDel(q.id)}>
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}

      <Account sync={sync} />
      <Settings data={data} actions={actions} />
    </div>
  );
}

function QuestForm({
  q,
  isNew,
  rewardPool,
  onSave,
  onCancel,
}: {
  q: Quest;
  isNew: boolean;
  rewardPool: string[];
  onSave: (q: Quest) => void;
  onCancel: () => void;
}) {
  const [customReward, setCustomReward] = useState(!!q.reward && !rewardPool.includes(q.reward));
  // Text fields hold exactly what's typed, so any value can be cleared; numbers are parsed on save.
  const [f, setF] = useState({
    name: q.name,
    emoji: isNew ? '' : q.emoji,
    target: isNew ? '' : String(q.target),
    every: isNew ? '' : String(q.every),
    hours: q.minutes && q.minutes >= 60 ? String(Math.floor(q.minutes / 60)) : '',
    mins: q.minutes && q.minutes % 60 ? String(q.minutes % 60) : '',
    unit: q.unit,
    category: q.category,
    goal: q.goal,
    reward: q.reward,
  });
  const [error, setError] = useState('');
  const set = (k: keyof typeof f, v: string) => setF({ ...f, [k]: v });
  const duration = (h: string, m: string) => {
    const total = Math.round((Number(h) || 0) * 60 + (Number(m) || 0));
    return total > 0 ? total : undefined;
  };
  const num = (v: string) => (v.trim() && Number(v) >= 1 ? Math.round(Number(v)) : undefined);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = num(f.target);
    if (!f.name.trim()) return setError('Give the quest a name.');
    if (!target) return setError('How many times per period? Enter 1 or more.');
    onSave({
      ...q,
      name: f.name.trim(),
      emoji: f.emoji.trim() || '⭐',
      target,
      every: num(f.every) ?? 1,
      unit: f.unit,
      minutes: duration(f.hours, f.mins),
      category: f.category,
      goal: f.goal,
      reward: f.reward,
    });
  };

  return (
    <form className="card form" onSubmit={submit}>
      <div className="row">
        <input className="emoji-in" placeholder="⭐" value={f.emoji} onChange={(e) => set('emoji', e.target.value)} maxLength={4} aria-label="Emoji" />
        <input autoFocus placeholder="Quest name, e.g. Choreo session" value={f.name} onChange={(e) => set('name', e.target.value)} />
      </div>
      <div className="row wrap">
        <label>
          Do it
          <input type="number" min={1} max={99} placeholder="2" aria-label="Times per period" value={f.target} onChange={(e) => set('target', e.target.value)} />
          time(s) every
          <input type="number" min={1} max={12} placeholder="1" aria-label="Period length" value={f.every} onChange={(e) => set('every', e.target.value)} />
          <select value={f.unit} onChange={(e) => set('unit', e.target.value as PeriodUnit)}>
            <option value="day">day(s)</option>
            <option value="week">week(s)</option>
            <option value="month">month(s)</option>
          </select>
        </label>
      </div>
      <div className="row wrap">
        <label>
          Session length
          <input type="number" min={0} max={23} placeholder="0" aria-label="Session hours" value={f.hours} onChange={(e) => set('hours', e.target.value)} /> h
          <input type="number" min={0} max={59} placeholder="0" aria-label="Session minutes" value={f.mins} onChange={(e) => set('mins', e.target.value)} /> min{' '}
          <span className="muted small">(optional)</span>
        </label>
        <label>
          Category
          <select value={f.category} onChange={(e) => set('category', e.target.value as Category)}>
            {CATS.map(([c, l]) => (
              <option key={c} value={c}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>
      <input placeholder="End goal (optional), e.g. Finish a full piece" value={f.goal} onChange={(e) => set('goal', e.target.value)} />
      <label className="reward-pick">
        🎁 Reward
        <select
          aria-label="Reward"
          value={customReward ? '__custom' : f.reward}
          onChange={(e) => {
            const v = e.target.value;
            setCustomReward(v === '__custom');
            set('reward', v === '__custom' ? '' : v);
          }}
        >
          <option value="">Random from your reward pool</option>
          {rewardPool.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
          <option value="__custom">Write my own…</option>
        </select>
      </label>
      {customReward && (
        <input autoFocus placeholder="Your reward, e.g. Order my favourite pizza" aria-label="Custom reward" value={f.reward} onChange={(e) => set('reward', e.target.value)} />
      )}
      {error && <p className="small err">{error}</p>}
      <div className="row end">
        <button type="button" className="btn ghost" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn primary">
          Save quest
        </button>
      </div>
    </form>
  );
}

function Settings({ data, actions }: { data: AppData; actions: Actions }) {
  const [newReward, setNewReward] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');

  const exportData = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `quest-backup-${ymd(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importData = async (file: File) => {
    try {
      const d = JSON.parse(await file.text()) as AppData;
      if (!Array.isArray(d.quests) || !Array.isArray(d.completions)) throw new Error('bad file');
      actions.update(() => ({ ...d, blocks: d.blocks ?? [], tasks: d.tasks ?? [], rewards: d.rewards ?? [], soundOn: d.soundOn ?? true, version: 1 }));
      setMsg('Backup restored.');
    } catch {
      setMsg("That file doesn't look like a quest backup.");
    }
  };

  return (
    <section className="card settings">
      <h3 className="section-title">🎁 Reward pool</h3>
      <p className="muted small">When you meet a quest's goal, a random one of these pops up, unless you picked a specific reward for that quest.</p>
      <ul className="log">
        {data.rewards.map((r, i) => (
          <li key={i}>
            <span>{r}</span>
            <button className="link" onClick={() => actions.update((d) => ({ ...d, rewards: d.rewards.filter((_, j) => j !== i) }))}>
              remove
            </button>
          </li>
        ))}
      </ul>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!newReward.trim()) return;
          actions.update((d) => ({ ...d, rewards: [...d.rewards, newReward.trim()] }));
          setNewReward('');
        }}
      >
        <input placeholder="Add a reward…" value={newReward} onChange={(e) => setNewReward(e.target.value)} />
        <button className="btn primary">Add</button>
      </form>

      <h3 className="section-title">⚙️ Settings</h3>
      <label className="row">
        <input type="checkbox" checked={data.soundOn} onChange={(e) => actions.update((d) => ({ ...d, soundOn: e.target.checked }))} />
        Sound effects
      </label>
      <div className="row wrap">
        <button className="btn ghost" onClick={exportData}>
          Export backup
        </button>
        <button className="btn ghost" onClick={() => fileRef.current?.click()}>
          Import backup
        </button>
        <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])} />
      </div>
      {msg && <p className="muted small">{msg}</p>}
    </section>
  );
}

function shortDate(d: Date) {
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

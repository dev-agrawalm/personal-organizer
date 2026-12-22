import { useState } from 'react';
import { useAppData } from './store';
import { levelInfo, questStatus, streakDays, totalXp, uid, xpFor } from './logic';
import { playCoin, playFanfare, playLevelUp } from './sound';
import type { AppData } from './types';
import { SYNC_LABEL, type SyncStatus } from './sync';
import { Today } from './components/Today';
import { Planner } from './components/Planner';
import { QuestList } from './components/QuestList';
import { RewardOverlay, type RewardEvent } from './components/RewardOverlay';
import './app.css';

type Tab = 'today' | 'plan' | 'quests';

export interface Actions {
  complete: (questId: string, opts?: { blockId?: string; at?: Date }) => void;
  undoCompletion: (completionId: string) => void;
  update: (fn: (d: AppData) => AppData) => void;
}

export default function App() {
  const [data, update, sync] = useAppData();
  const [tab, setTab] = useState<Tab>('today');
  const [toast, setToast] = useState<string | null>(null);
  const [reward, setReward] = useState<RewardEvent | null>(null);

  const xp = totalXp(data);
  const lvl = levelInfo(xp);
  const streak = streakDays(data, new Date());

  const actions: Actions = {
    update,
    complete(questId, opts = {}) {
      const q = data.quests.find((x) => x.id === questId);
      if (!q) return;
      const at = opts.at ?? new Date();
      const c = { id: uid(), questId, at: at.toISOString(), blockId: opts.blockId };
      const next: AppData = {
        ...data,
        completions: [...data.completions, c],
        blocks: opts.blockId ? data.blocks.map((b) => (b.id === opts.blockId ? { ...b, done: true } : b)) : data.blocks,
      };
      update(() => next);

      const before = questStatus(q, data.completions, at);
      const after = questStatus(q, next.completions, at);
      const newLvl = levelInfo(totalXp(next));
      const gained = xpFor(q);

      if (newLvl.level > lvl.level) {
        if (data.soundOn) playLevelUp();
        setReward({ kind: 'level', title: `Level ${newLvl.level}!`, body: pickReward(data, ''), emoji: '⭐' });
      } else if (!before.complete && after.complete) {
        if (data.soundOn) playFanfare();
        setReward({
          kind: 'goal',
          title: `${q.name}: goal met!`,
          body: pickReward(data, q.reward),
          emoji: q.emoji,
          sub: `${after.done}/${after.target} ${q.unit === 'day' ? 'today' : 'done'} · +${gained} XP`,
        });
      } else {
        if (data.soundOn) playCoin();
        setToast(`${q.emoji} +${gained} XP · ${after.done}/${after.target}`);
        window.setTimeout(() => setToast(null), 2200);
      }
    },
    undoCompletion(id) {
      update((d) => {
        const c = d.completions.find((x) => x.id === id);
        return {
          ...d,
          completions: d.completions.filter((x) => x.id !== id),
          blocks: c?.blockId ? d.blocks.map((b) => (b.id === c.blockId ? { ...b, done: false } : b)) : d.blocks,
        };
      });
    },
  };

  return (
    <div className="app">
      <header className="hud">
        <div className="hud-level">
          <span className="lvl">Lv {lvl.level}</span>
          <div className="xpbar" title={`${lvl.into}/${lvl.need} XP`}>
            <div style={{ width: `${(lvl.into / lvl.need) * 100}%` }} />
          </div>
          <span className="xptext">
            {lvl.into}/{lvl.need} XP
          </span>
        </div>
        <button className={`hud-sync ${sync.status}`} title={SYNC_LABEL[sync.status]} onClick={() => setTab('quests')}>
          {SYNC_ICON[sync.status]}
        </button>
        <div className="hud-streak" title="Days in a row with at least one quest done">
          🔥 {streak}
        </div>
      </header>

      <main>
        {tab === 'today' && <Today data={data} actions={actions} goPlan={() => setTab('plan')} />}
        {tab === 'plan' && <Planner data={data} actions={actions} />}
        {tab === 'quests' && <QuestList data={data} actions={actions} sync={sync} />}
      </main>

      <nav className="tabs">
        {(
          [
            ['today', '⚔️', 'Today'],
            ['plan', '🗓️', 'Plan'],
            ['quests', '📜', 'Quests'],
          ] as const
        ).map(([id, icon, label]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
            <span>{icon}</span>
            {label}
          </button>
        ))}
      </nav>

      {toast && <div className="toast">{toast}</div>}
      {reward && <RewardOverlay ev={reward} onClose={() => setReward(null)} />}
    </div>
  );
}

const SYNC_ICON: Record<SyncStatus, string> = { local: '📱', syncing: '🔄', synced: '☁️', offline: '📴', error: '⚠️' };

function pickReward(d: AppData, custom: string) {
  if (custom.trim()) return custom;
  if (!d.rewards.length) return 'Nice work!';
  return d.rewards[Math.floor(Math.random() * d.rewards.length)];
}

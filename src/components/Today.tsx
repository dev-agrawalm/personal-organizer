import type { Actions } from '../App';
import type { AppData } from '../types';
import { allStatuses, blockMinutesFor, uid, ymd } from '../logic';
import { QuestCard } from './QuestCard';

export function Today({ data, actions }: { data: AppData; actions: Actions }) {
  const now = new Date();
  const today = ymd(now);
  const statuses = allStatuses(data, now);

  // Due today first, then ones that are ahead of pace (shown dimmed).
  const active = [...statuses.filter((s) => !s.complete && s.neededToday > 0), ...statuses.filter((s) => !s.complete && s.neededToday === 0)];
  const cleared = statuses.filter((s) => s.complete);

  const qById = new Map(data.quests.map((q) => [q.id, q]));

  const planned = new Set(data.blocks.filter((b) => b.date === today).map((b) => b.questId));
  /** Takes back the quest's latest session, so a completed quest becomes active again. */
  const markIncomplete = (questId: string) => {
    const last = data.completions.filter((c) => c.questId === questId).sort((x, y) => y.at.localeCompare(x.at))[0];
    if (last) actions.undoCompletion(last.id);
  };
  /** Toggles the quest in today's plan: adds one instance, or removes it if it's already there. */
  const plan = (questId: string) =>
    actions.update((d) =>
      d.blocks.some((b) => b.date === today && b.questId === questId)
        ? { ...d, blocks: d.blocks.filter((b) => !(b.date === today && b.questId === questId)) }
        : { ...d, blocks: [...d.blocks, { id: uid(), date: today, start: '', questId, minutes: blockMinutesFor(qById.get(questId)), done: false }] },
    );


  return (
    <div className="view">
      <section>
        <h3 className="section-title">⚔️ Active quests</h3>
        {active.length === 0 && <p className="muted empty">Nothing left for today ✨</p>}
        {active.map((s) => (
          <QuestCard
            key={s.quest.id}
            s={s}
            dim={s.neededToday === 0}
            onDone={() => actions.complete(s.quest.id)}
            onPlan={() => plan(s.quest.id)}
            planned={planned.has(s.quest.id)}
          />
        ))}
      </section>

      {cleared.length > 0 && (
        <section>
          <h3 className="section-title">🏆 Completed quests</h3>
          {cleared.map((s) => (
            <QuestCard key={s.quest.id} s={s} dim onUndo={() => markIncomplete(s.quest.id)} />
          ))}
        </section>
      )}
    </div>
  );
}

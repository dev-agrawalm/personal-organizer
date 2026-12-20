export interface RewardEvent {
  kind: 'goal' | 'level';
  title: string;
  body: string;
  emoji: string;
  sub?: string;
}

export function RewardOverlay({ ev, onClose }: { ev: RewardEvent; onClose: () => void }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className={`reward ${ev.kind}`} onClick={(e) => e.stopPropagation()}>
        <div className="confetti" aria-hidden>
          {Array.from({ length: 18 }, (_, i) => (
            <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 6) * 0.08}s` }} />
          ))}
        </div>
        <div className="reward-emoji">{ev.emoji}</div>
        <div className="reward-kicker">{ev.kind === 'level' ? 'LEVEL UP' : 'QUEST GOAL COMPLETE'}</div>
        <h2>{ev.title}</h2>
        {ev.sub && <p className="muted">{ev.sub}</p>}
        <p className="reward-body">🎁 {ev.body}</p>
        <button className="btn primary" onClick={onClose}>
          Claim reward
        </button>
      </div>
    </div>
  );
}

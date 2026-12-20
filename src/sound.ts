let ctx: AudioContext | null = null;

function tone(freq: number, startAt: number, dur: number, gain = 0.15) {
  if (!ctx) ctx = new AudioContext();
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'triangle';
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, ctx.currentTime + startAt);
  g.gain.linearRampToValueAtTime(gain, ctx.currentTime + startAt + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startAt + dur);
  o.connect(g).connect(ctx.destination);
  o.start(ctx.currentTime + startAt);
  o.stop(ctx.currentTime + startAt + dur + 0.05);
}

/** Small "coin" blip for a completed session. */
export function playCoin() {
  tone(988, 0, 0.08);
  tone(1319, 0.08, 0.25);
}

/** Fanfare for hitting a period goal. */
export function playFanfare() {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.3));
  tone(1047, 0.5, 0.6, 0.12);
  tone(1319, 0.5, 0.6, 0.08);
}

/** Level-up arpeggio. */
export function playLevelUp() {
  [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.07, 0.25));
}

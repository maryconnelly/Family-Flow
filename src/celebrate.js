// Little rewards for kid mode: synthesized sounds (no audio files) and DOM confetti.
let ctx = null;
function audio() {
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq, start, length, { type = 'sine', volume = 0.18 } = {}) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + start;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + length + 0.05);
}

export const SOUNDS = {
  ding: () => { tone(880, 0, 0.25); tone(1320, 0.1, 0.35); },
  step: () => tone(660, 0, 0.15, { type: 'triangle' }),
  pop: () => { tone(520, 0, 0.12, { type: 'triangle' }); tone(1040, 0.06, 0.2, { type: 'triangle' }); },
  fanfare: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, i === 3 ? 0.7 : 0.25, { type: 'triangle', volume: 0.2 })),
  timer: () => [0, 0.35, 0.7].forEach((t) => tone(988, t, 0.25, { type: 'square', volume: 0.08 })),
  coin: () => { tone(988, 0, 0.1, { type: 'square', volume: 0.07 }); tone(1319, 0.08, 0.3, { type: 'square', volume: 0.07 }); },
};

export function play(name, muted) {
  if (!muted) SOUNDS[name]?.();
}

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const COLORS = ['#f6c343', '#ef6f6c', '#5bc0eb', '#9bc53d', '#c879ff', '#ff9f1c'];

// Bursts confetti from a point (defaults to the middle of the screen). `big` rains it from the top instead.
export function confetti({ x, y, big = false, pieces } = {}) {
  if (reduced()) return;
  const n = pieces ?? (big ? 140 : 36);
  const layer = document.createElement('div');
  layer.className = 'confetti-layer';
  document.body.appendChild(layer);
  const ox = x ?? window.innerWidth / 2;
  const oy = y ?? window.innerHeight / 2;
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    const angle = Math.random() * Math.PI * 2;
    const dist = 80 + Math.random() * 180;
    const startX = big ? Math.random() * window.innerWidth : ox;
    const startY = big ? -20 : oy;
    const dx = big ? (Math.random() - 0.5) * 200 : Math.cos(angle) * dist;
    const dy = big ? window.innerHeight + 40 : Math.sin(angle) * dist + 160;
    p.style.cssText = `left:${startX}px;top:${startY}px;background:${COLORS[i % COLORS.length]};--dx:${dx}px;--dy:${dy}px;--rot:${Math.random() * 720 - 360}deg;`
      + `animation-duration:${big ? 1.8 + Math.random() * 1.4 : 0.9 + Math.random() * 0.5}s;animation-delay:${big ? Math.random() * 0.6 : 0}s;`
      + (Math.random() < 0.4 ? 'border-radius:50%;' : '');
    layer.appendChild(p);
  }
  setTimeout(() => layer.remove(), big ? 4000 : 1700);
}

// One musical note (for the copy-me game's colored pads).
export function note(freq, muted, length = 0.4) {
  if (!muted) tone(freq, 0, length, { type: 'triangle', volume: 0.2 });
}

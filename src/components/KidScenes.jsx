import { useEffect, useState } from 'react';

// Illustrated backgrounds for kid mode: layered SVG scenes with depth, light and a little gentle motion.
// Drawn in code (no image files), deterministic so a scene looks the same every time.

function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}
const range = (n) => Array.from({ length: n }, (_, i) => i);

/* ---------- Time of day ---------- */

// dawn 5–8, day 8–5, dusk 5–8 PM, night 8 PM–5 AM.
export function phaseOf(date = new Date()) {
  const h = date.getHours() + date.getMinutes() / 60;
  if (h >= 5 && h < 8) return 'dawn';
  if (h >= 8 && h < 17) return 'day';
  if (h >= 17 && h < 20) return 'dusk';
  return 'night';
}

const PHASE_SKY = {
  dawn: ['#7a86c9', '#f4a6a6', '#ffd9a8'],
  dusk: ['#3d3b7c', '#d9607f', '#ffa45c'],
  night: ['#070d2b', '#15214f', '#2c3a72'],
};
// How the ground and everything else is tinted: none by day, warm at dawn and dusk, deep blue at night.
const PHASE_TINT = { dawn: ['#ffb27a', 0.22], dusk: ['#ff7a45', 0.3], night: ['#0b1650', 0.6] };

// Replaces a scene's daytime sky outside the daytime.
function PhaseSky({ phase }) {
  if (phase === 'day') return null;
  const [a, b, c] = PHASE_SKY[phase];
  return (
    <>
      <linearGradient id={`phase-sky-${phase}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={a} /><stop offset="0.55" stopColor={b} /><stop offset="0.85" stopColor={c} /></linearGradient>
      <rect width="1600" height="1000" fill={`url(#phase-sky-${phase})`} />
    </>
  );
}

// The sun climbs from the left at dawn, sits high by day and sets on the right at dusk; at night there's a moon and stars.
function Celestial({ phase, day = [1300, 170] }) {
  if (phase === 'night') {
    const r = rng(41);
    return (
      <>
        {range(120).map((i) => {
          const y = r() * 560;
          return <circle key={i} cx={r() * 1600} cy={y} r={0.7 + r() * 1.6} fill="#fff" opacity={0.9 - y / 900} className={i % 5 ? undefined : 'scene-twinkle'} style={i % 5 ? undefined : { animationDuration: `${2 + (i % 4)}s` }} />;
        })}
        <circle cx="1240" cy="300" r="130" fill="#e8eeff" opacity="0.35" filter="url(#glow)" />
        <mask id="moon-crescent"><rect width="1600" height="1000" fill="#fff" /><circle cx="1264" cy="286" r="52" fill="#000" /></mask>
        <circle cx="1240" cy="300" r="58" fill="#fffbe8" mask="url(#moon-crescent)" />
      </>
    );
  }
  const [x, y, core, glow] = phase === 'dawn' ? [260, 560, '#ffd27a', '#ffb070'] : phase === 'dusk' ? [1340, 580, '#ff9a4a', '#ff7043'] : [day[0], day[1], '#fff4b0', '#fff6c8'];
  return (
    <>
      <circle cx={x} cy={y} r={phase === 'day' ? 140 : 220} fill={glow} opacity={phase === 'day' ? 0.6 : 0.55} filter="url(#glow)" />
      <circle cx={x} cy={y} r={phase === 'day' ? 62 : 80} fill={core} />
    </>
  );
}

// Tints the land (fading out toward the top so the sky keeps its own colors).
function PhaseTint({ phase }) {
  if (phase === 'day') return null;
  const [color, amount] = PHASE_TINT[phase];
  return (
    <>
      <linearGradient id={`phase-tint-${phase}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={color} stopOpacity={amount * 0.45} /><stop offset="0.5" stopColor={color} stopOpacity={amount} /><stop offset="1" stopColor={color} stopOpacity={amount} />
      </linearGradient>
      <rect width="1600" height="1000" fill={`url(#phase-tint-${phase})`} style={{ mixBlendMode: 'multiply' }} />
    </>
  );
}

function Cloud({ x, y, s = 1, opacity = 0.95, className = '' }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} opacity={opacity} className={className}>
      <g filter="url(#soft)">
        <ellipse cx="0" cy="0" rx="120" ry="42" fill="#fff" />
        <ellipse cx="-55" cy="-22" rx="60" ry="45" fill="#fff" />
        <ellipse cx="30" cy="-40" rx="70" ry="55" fill="#fff" />
        <ellipse cx="90" cy="-10" rx="50" ry="35" fill="#fff" />
      </g>
      <ellipse cx="10" cy="22" rx="110" ry="14" fill="#c9d9ea" opacity="0.5" />
    </g>
  );
}

function Tree({ x, y, s = 1, dark = '#2f6b2f', light = '#4c9a3f' }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-6" y="-10" width="12" height="60" fill="#6b4a2b" />
      <circle cx="0" cy="-40" r="42" fill={dark} />
      <circle cx="-26" cy="-22" r="30" fill={dark} />
      <circle cx="26" cy="-24" r="32" fill={dark} />
      <circle cx="-10" cy="-55" r="26" fill={light} opacity="0.7" />
      <circle cx="18" cy="-38" r="18" fill={light} opacity="0.5" />
    </g>
  );
}

const Defs = () => (
  <defs>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3" /></filter>
    <filter id="blur8" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="8" /></filter>
    <filter id="blur30" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="30" /></filter>
    <filter id="glow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="25" /></filter>
  </defs>
);

function SkyScene({ phase }) {
  return (
    <>
      <linearGradient id="sky-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3f8fdc" /><stop offset="0.6" stopColor="#9fd0f5" /><stop offset="1" stopColor="#e6f4ff" /></linearGradient>
      <linearGradient id="sky-hill1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8fb9a8" /><stop offset="1" stopColor="#a9cbbd" /></linearGradient>
      <linearGradient id="sky-hill2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6fae5a" /><stop offset="1" stopColor="#4f8f3f" /></linearGradient>
      <linearGradient id="sky-hill3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5fae45" /><stop offset="1" stopColor="#3c7f2c" /></linearGradient>
      <rect width="1600" height="1000" fill="url(#sky-sky)" />
      <PhaseSky phase={phase} />
      <Celestial phase={phase} day={[1300, 170]} />
      <g className="scene-drift-slow"><Cloud x={260} y={180} s={1.1} /><Cloud x={1000} y={300} s={0.7} opacity={0.85} /></g>
      <g className="scene-drift"><Cloud x={640} y={130} s={0.8} /><Cloud x={1450} y={420} s={0.55} opacity={0.8} /></g>
      <path d="M0 690 C 250 600 450 640 700 610 S 1200 560 1600 640 V1000 H0Z" fill="url(#sky-hill1)" />
      <path d="M0 780 C 300 690 520 760 820 700 S 1300 690 1600 750 V1000 H0Z" fill="url(#sky-hill2)" />
      {[[180, 735, 0.8], [1180, 712, 0.7], [1420, 735, 0.9]].map(([x, y, s]) => <Tree key={x} x={x} y={y} s={s} />)}
      <path d="M0 880 C 380 800 700 860 1000 830 S 1400 820 1600 860 V1000 H0Z" fill="url(#sky-hill3)" />
    </>
  );
}

function MeadowScene({ phase }) {
  const r = rng(7);
  const colors = ['#fff', '#ffd84d', '#ff8fb1', '#c69bff', '#ff6b5a'];
  const flowers = range(140).map((i) => {
    const y = 820 + r() * 180;
    return { x: r() * 1600, y, s: 0.5 + ((y - 820) / 180) * 1.1, c: colors[i % colors.length] };
  });
  return (
    <>
      <linearGradient id="md-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7cc4f0" /><stop offset="0.7" stopColor="#ffe9b8" /><stop offset="1" stopColor="#fff6dc" /></linearGradient>
      <linearGradient id="md-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b7d6a0" /><stop offset="1" stopColor="#9cc685" /></linearGradient>
      <linearGradient id="md-mid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8cc65c" /><stop offset="1" stopColor="#6aa844" /></linearGradient>
      <linearGradient id="md-near" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#79c14a" /><stop offset="1" stopColor="#4e9a2e" /></linearGradient>
      <rect width="1600" height="1000" fill="url(#md-sky)" />
      <PhaseSky phase={phase} />
      <Celestial phase={phase} day={[300, 230]} />
      <g className="scene-drift-slow"><Cloud x={900} y={170} s={0.9} /><Cloud x={1400} y={260} s={0.6} opacity={0.85} /></g>
      <path d="M0 640 C 200 580 400 610 650 590 S 1100 560 1600 620 V1000 H0Z" fill="url(#md-far)" />
      {[[1250, 610, 0.45], [1330, 605, 0.4], [420, 612, 0.42]].map(([x, y, s]) => <Tree key={x} x={x} y={y} s={s} dark="#4f8a3a" light="#6fae52" />)}
      <path d="M0 740 C 280 670 560 720 860 680 S 1350 670 1600 710 V1000 H0Z" fill="url(#md-mid)" />
      <g stroke="#8a6440" strokeWidth="6" strokeLinecap="round">
        <path d="M980 700 L 1600 760" fill="none" /><path d="M980 730 L 1600 795" fill="none" />
        {range(8).map((i) => <line key={i} x1={1000 + i * 85} y1={690 + i * 8} x2={1000 + i * 85} y2={750 + i * 8} />)}
      </g>
      <path d="M0 830 C 320 780 700 840 1000 805 S 1400 800 1600 830 V1000 H0Z" fill="url(#md-near)" />
      {flowers.map((f, i) => (
        <g key={i} transform={`translate(${f.x} ${f.y}) scale(${f.s})`}>
          <line x1="0" y1="0" x2="0" y2="14" stroke="#3f7f25" strokeWidth="2" />
          {range(5).map((p) => <circle key={p} cx={Math.cos((p / 5) * 6.283) * 5} cy={Math.sin((p / 5) * 6.283) * 5} r="4" fill={f.c} />)}
          <circle r="3" fill="#f2a900" />
        </g>
      ))}
      <g className="scene-flutter"><path d="M700 520 c -20 -30 -40 -10 -20 10 c -20 20 0 30 20 0 c 20 30 40 20 20 0 c 20 -20 0 -40 -20 -10z" fill="#ff9f43" /></g>
    </>
  );
}

function OceanScene({ phase }) {
  const r = rng(11);
  const bubbles = range(28).map(() => ({ x: r() * 1600, r: 3 + r() * 9, d: 6 + r() * 8, delay: -r() * 14 }));
  const weeds = range(14).map((i) => ({ x: 40 + i * 118 + r() * 40, h: 160 + r() * 200, c: r() > 0.5 ? '#2e8b57' : '#3fa66a' }));
  const fish = [[300, 380, 1, '#ffb347'], [1150, 300, -0.8, '#ff6f61'], [800, 520, 0.6, '#ffd166'], [1350, 600, -0.5, '#7bdff2']];
  return (
    <>
      <linearGradient id="oc-water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5fd0e8" /><stop offset="0.45" stopColor="#1f8fc4" /><stop offset="1" stopColor="#0b4f86" /></linearGradient>
      <linearGradient id="oc-ray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0.45" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
      <linearGradient id="oc-sand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e8cf97" /><stop offset="1" stopColor="#c9a867" /></linearGradient>
      <rect width="1600" height="1000" fill="url(#oc-water)" />
      <g className="scene-shimmer" opacity={phase === 'night' ? 0.12 : phase === 'day' ? 1 : 0.6}>
        {[[200, 140], [520, 90], [900, 160], [1250, 110]].map(([x, w], i) => <polygon key={i} points={`${x},0 ${x + w},0 ${x + w * 2.4},1000 ${x + w * 0.8},1000`} fill="url(#oc-ray)" />)}
      </g>
      <path d="M0 120 Q 100 100 200 120 T 400 120 T 600 120 T 800 120 T 1000 120 T 1200 120 T 1400 120 T 1600 120 V0 H0Z" fill="#9be7f5" opacity="0.35" />
      {fish.map(([x, y, s, c], i) => (
        <g key={i} className="scene-swim" style={{ animationDelay: `${-i * 3}s` }}>
          <g transform={`translate(${x} ${y}) scale(${s} ${Math.abs(s)})`}>
            <ellipse rx="44" ry="24" fill={c} />
            <polygon points="-40,0 -72,-22 -72,22" fill={c} />
            <path d="M -5 -22 Q 10 -40 25 -20" fill={c} opacity="0.8" />
            <circle cx="24" cy="-6" r="6" fill="#fff" /><circle cx="26" cy="-6" r="3" fill="#123" />
            <path d="M0 -20 Q 8 0 0 20" stroke="#fff" strokeOpacity="0.5" strokeWidth="5" fill="none" />
          </g>
        </g>
      ))}
      <path d="M0 860 C 300 820 600 880 900 850 S 1400 830 1600 860 V1000 H0Z" fill="url(#oc-sand)" />
      {weeds.map((w, i) => (
        <path key={i} className="scene-sway" style={{ transformOrigin: `${w.x}px 900px`, animationDelay: `${-i * 0.7}s` }}
          d={`M${w.x} 900 C ${w.x - 30} ${900 - w.h * 0.3}, ${w.x + 30} ${900 - w.h * 0.6}, ${w.x} ${900 - w.h}`} stroke={w.c} strokeWidth="14" fill="none" strokeLinecap="round" />
      ))}
      {[[260, 900, '#ff7f7f'], [700, 905, '#ff9fd2'], [1300, 895, '#ffa94d']].map(([x, y, c], i) => (
        <g key={i} fill={c}><circle cx={x} cy={y - 30} r="26" /><circle cx={x - 28} cy={y - 10} r="20" /><circle cx={x + 26} cy={y - 8} r="22" /><circle cx={x} cy={y - 62} r="16" /></g>
      ))}
      <g fill="#f6e4b8">{[[480, 945], [1080, 930], [1480, 950]].map(([x, y], i) => <path key={i} d={`M${x} ${y} l 14 -26 l 14 26 z`} />)}</g>
      {bubbles.map((b, i) => (
        <circle key={i} className="scene-bubble" cx={b.x} cy="1020" r={b.r} fill="none" stroke="#fff" strokeOpacity="0.7" strokeWidth="2"
          style={{ animationDuration: `${b.d}s`, animationDelay: `${b.delay}s` }} />
      ))}
    </>
  );
}

function SpaceScene() {
  const r = rng(23);
  const stars = range(220).map(() => ({ x: r() * 1600, y: r() * 1000, r: r() < 0.9 ? 0.6 + r() * 1.2 : 1.8 + r() * 1.2, tw: r() < 0.25, d: 2 + r() * 4 }));
  return (
    <>
      <radialGradient id="sp-bg" cx="0.5" cy="0.2" r="1"><stop offset="0" stopColor="#2a1f5c" /><stop offset="0.55" stopColor="#0f0b2a" /><stop offset="1" stopColor="#05040f" /></radialGradient>
      <radialGradient id="sp-planet" cx="0.35" cy="0.35" r="0.75"><stop offset="0" stopColor="#ffcf8a" /><stop offset="0.5" stopColor="#e2774b" /><stop offset="1" stopColor="#6e2b3a" /></radialGradient>
      <radialGradient id="sp-moon" cx="0.5" cy="0" r="1"><stop offset="0" stopColor="#d9dbe6" /><stop offset="1" stopColor="#8a8ea6" /></radialGradient>
      <rect width="1600" height="1000" fill="url(#sp-bg)" />
      <ellipse cx="420" cy="300" rx="380" ry="160" fill="#7b3fe4" opacity="0.35" filter="url(#blur30)" />
      <ellipse cx="1150" cy="520" rx="300" ry="130" fill="#e43f8a" opacity="0.22" filter="url(#blur30)" />
      <ellipse cx="800" cy="200" rx="260" ry="90" fill="#3fa9e4" opacity="0.2" filter="url(#blur30)" />
      {stars.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" className={s.tw ? 'scene-twinkle' : undefined} style={s.tw ? { animationDuration: `${s.d}s` } : undefined} />
      ))}
      <g transform="translate(1260 260)">
        <circle r="150" fill="#ffb26b" opacity="0.25" filter="url(#glow)" />
        <ellipse rx="230" ry="46" fill="none" stroke="#f4d6a0" strokeOpacity="0.55" strokeWidth="14" transform="rotate(-18)" />
        <circle r="110" fill="url(#sp-planet)" />
        <path d="M-105 -20 Q 0 -5 105 -30 M-108 15 Q 0 30 108 5" stroke="#fff" strokeOpacity="0.15" strokeWidth="10" fill="none" />
        <path d="M -230 0 A 230 46 0 0 0 230 0" fill="none" stroke="#f4d6a0" strokeOpacity="0.8" strokeWidth="14" transform="rotate(-18)" />
      </g>
      <circle cx="260" cy="170" r="34" fill="#cfd8ff" opacity="0.9" />
      <circle cx="250" cy="162" r="34" fill="#151033" opacity="0.6" />
      <g className="scene-drift">
        <g transform="translate(700 420) rotate(35)">
          <path d="M0 -50 C 18 -30 18 20 12 40 H -12 C -18 20 -18 -30 0 -50Z" fill="#eef1f8" />
          <circle cy="-8" r="9" fill="#5bc0eb" stroke="#9aa4c0" strokeWidth="3" />
          <path d="M-12 20 L -26 44 L -12 40Z M12 20 L 26 44 L 12 40Z" fill="#ef6f6c" />
          <path d="M-8 42 Q 0 80 8 42Z" fill="#ffb347" className="scene-flame" />
        </g>
      </g>
      <path d="M0 860 C 300 820 700 840 1000 830 S 1450 850 1600 840 V1000 H0Z" fill="url(#sp-moon)" />
      {[[200, 910, 40], [620, 880, 24], [980, 930, 55], [1400, 900, 30]].map(([x, y, rr], i) => (
        <g key={i}><ellipse cx={x} cy={y} rx={rr} ry={rr * 0.35} fill="#6f7390" /><ellipse cx={x} cy={y - rr * 0.08} rx={rr * 0.8} ry={rr * 0.25} fill="#585b75" /></g>
      ))}
    </>
  );
}

function JungleScene({ phase }) {
  const leaf = (x, y, s, rot, c) => (
    <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      <path d="M0 0 C 40 -60 140 -70 220 -10 C 140 30 50 40 0 0Z" fill={c} />
      <path d="M0 0 C 70 -20 150 -20 220 -10" stroke="#0f3d1c" strokeOpacity="0.35" strokeWidth="4" fill="none" />
    </g>
  );
  return (
    <>
      <linearGradient id="jg-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#cfeec0" /><stop offset="0.5" stopColor="#7fbf6a" /><stop offset="1" stopColor="#2f6e36" /></linearGradient>
      <linearGradient id="jg-ray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fffbd0" stopOpacity="0.55" /><stop offset="1" stopColor="#fffbd0" stopOpacity="0" /></linearGradient>
      <rect width="1600" height="1000" fill="url(#jg-bg)" />
      <PhaseSky phase={phase} />
      {phase === 'night' && <Celestial phase={phase} />}
      <g opacity="0.45" filter="url(#blur8)">
        {[150, 420, 700, 980, 1250, 1500].map((x, i) => (
          <g key={x}><rect x={x - 18} y="250" width="36" height="750" fill="#4f8a4a" /><ellipse cx={x} cy={250} rx={130 + (i % 2) * 40} ry="90" fill="#5d9b55" /></g>
        ))}
      </g>
      <g className="scene-shimmer" opacity={phase === 'night' ? 0 : phase === 'day' ? 1 : 0.5}>
        {[[300, 120], [760, 90], [1150, 140]].map(([x, w], i) => <polygon key={i} points={`${x},0 ${x + w},0 ${x + w * 2},1000 ${x + w * 0.6},1000`} fill="url(#jg-ray)" />)}
      </g>
      <g opacity="0.85">
        {[260, 880, 1380].map((x, i) => (
          <g key={x}><rect x={x - 30} y="150" width="60" height="850" fill="#5a3d24" /><rect x={x - 30} y="150" width="18" height="850" fill="#76532f" />
            <ellipse cx={x} cy={170} rx={210} ry="120" fill={i === 1 ? '#2f7a37' : '#3a8a3e'} /></g>
        ))}
      </g>
      {[[120, 0, 380], [560, 0, 300], [1060, 0, 420], [1480, 0, 340]].map(([x, , len], i) => (
        <path key={i} className="scene-sway" style={{ transformOrigin: `${x}px 0px`, animationDelay: `${-i * 1.3}s` }}
          d={`M${x} 0 C ${x + 30} ${len * 0.3}, ${x - 30} ${len * 0.7}, ${x + 10} ${len}`} stroke="#3d7a2a" strokeWidth="7" fill="none" />
      ))}
      <path d="M0 880 C 300 840 700 900 1000 860 S 1450 870 1600 880 V1000 H0Z" fill="#245a2a" />
      {leaf(-40, 980, 1.6, -40, '#2e7d32')}{leaf(40, 1000, 1.3, -70, '#388e3c')}{leaf(1640, 980, 1.6, 220, '#2e7d32')}
      {leaf(1560, 1010, 1.3, 250, '#43a047')}{leaf(-60, 120, 1.4, 20, '#1b5e20')}{leaf(1660, 80, 1.5, 160, '#1b5e20')}
      {leaf(700, 1030, 1.1, -95, '#2e7d32')}{leaf(900, 1030, 1.1, -85, '#388e3c')}
      <g className="scene-flutter" transform="translate(1180 420)">
        <path d="M0 0 c -30 -30 -60 0 -20 20 c -40 20 -10 50 20 10 c 30 40 60 10 20 -10 c 40 -20 10 -50 -20 -20z" fill="#3fa9f5" />
        <path d="M0 -14 v 34" stroke="#123" strokeWidth="4" strokeLinecap="round" />
      </g>
      {/* A parrot perched on a branch */}
      <path d="M300 560 C 420 545 520 552 640 540" stroke="#5a3d24" strokeWidth="16" fill="none" strokeLinecap="round" />
      <g transform="translate(470 470)">
        <path d="M-6 60 L -26 170 L -6 160 L 4 175 L 12 60Z" fill="#1e88e5" />
        <path d="M2 62 L 10 165 L 22 150Z" fill="#fdd835" />
        <ellipse cx="0" cy="20" rx="34" ry="52" fill="#e53935" />
        <path d="M-30 0 C -50 40 -40 80 -10 90 C -20 60 -18 30 -30 0Z" fill="#1e88e5" />
        <path d="M-28 30 C -40 55 -32 75 -16 82 C -22 62 -22 45 -28 30Z" fill="#fdd835" />
        <circle cx="6" cy="-34" r="28" fill="#e53935" />
        <ellipse cx="18" cy="-38" rx="12" ry="10" fill="#fff" />
        <circle cx="20" cy="-38" r="5" fill="#111" />
        <path d="M28 -30 C 52 -32 54 -10 38 -2 C 42 -14 38 -20 28 -18Z" fill="#424242" />
        <path d="M28 -30 C 44 -30 46 -22 40 -16 L 28 -18Z" fill="#9e9e9e" />
        <path d="M-12 70 l -6 16 M 8 70 l 4 16" stroke="#555" strokeWidth="5" strokeLinecap="round" />
      </g>
      {/* Leafy canopy across the top so it never looks cut off */}
      <g>
        {range(17).map((i) => <circle key={i} cx={i * 100} cy={-20 + (i % 3) * 18} r={90 + (i % 2) * 25} fill={i % 2 ? '#2e7d32' : '#1b5e20'} />)}
        {range(16).map((i) => <circle key={`l${i}`} cx={50 + i * 100} cy={40 + (i % 2) * 20} r="55" fill="#388e3c" opacity="0.9" />)}
      </g>
      {/* Ferns and bushes along the ground */}
      {range(9).map((i) => (
        <g key={`b${i}`} transform={`translate(${i * 200 + 60} 900)`}>
          <circle cx="-40" cy="0" r="55" fill="#2e6b30" /><circle cx="30" cy="-10" r="65" fill="#357a38" /><circle cx="90" cy="5" r="45" fill="#2e6b30" />
        </g>
      ))}
      {leaf(-40, 990, 1.6, -40, '#2e7d32')}{leaf(1640, 990, 1.6, 220, '#2e7d32')}
    </>
  );
}

function CandyScene({ phase }) {
  const r = rng(5);
  const sprinkles = range(90).map(() => ({ x: r() * 1600, y: 700 + r() * 300, rot: r() * 180, c: ['#ff6b9d', '#7ad3ff', '#ffe066', '#a0e57a', '#c9a0ff'][Math.floor(r() * 5)] }));
  const lolly = (x, y, s, a, b) => (
    <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-5" y="0" width="10" height="200" rx="5" fill="#fff" />
      <circle r="70" fill={a} />
      <path d="M0 0 m -50 0 a 50 50 0 1 0 100 0 a 38 38 0 1 0 -76 0 a 26 26 0 1 0 52 0 a 14 14 0 1 0 -28 0" fill="none" stroke={b} strokeWidth="12" />
      <ellipse cx="-25" cy="-35" rx="18" ry="10" fill="#fff" opacity="0.5" transform="rotate(-30 -25 -35)" />
    </g>
  );
  return (
    <>
      <linearGradient id="cd-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffb3d9" /><stop offset="0.6" stopColor="#ffe0f0" /><stop offset="1" stopColor="#fff6d6" /></linearGradient>
      <linearGradient id="cd-hill1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b8f2e6" /><stop offset="1" stopColor="#8fe3d0" /></linearGradient>
      <linearGradient id="cd-hill2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ff9ecb" /><stop offset="1" stopColor="#f472b0" /></linearGradient>
      <rect width="1600" height="1000" fill="url(#cd-sky)" />
      <PhaseSky phase={phase} />
      {phase !== 'day' && <Celestial phase={phase} />}
      <g className="scene-drift-slow">
        {[[300, 200, 1, '#fff'], [1100, 150, 0.8, '#ffd6ec'], [1450, 320, 0.6, '#e8d6ff']].map(([x, y, s, c]) => (
          <g key={x} transform={`translate(${x} ${y}) scale(${s})`} filter="url(#soft)" fill={c}>
            <circle r="60" /><circle cx="-60" cy="15" r="45" /><circle cx="60" cy="15" r="50" /><circle cx="0" cy="30" r="50" />
          </g>
        ))}
      </g>
      <path d="M0 650 C 250 580 450 620 700 600 S 1250 560 1600 620 V1000 H0Z" fill="url(#cd-hill1)" />
      <path d="M0 650 C 250 580 450 620 700 600 S 1250 560 1600 620 V660 H0Z" fill="#fff" opacity="0.6" />
      {lolly(220, 470, 0.9, '#ff6b9d', '#fff')}{lolly(1380, 450, 1.05, '#7ad3ff', '#fff')}{lolly(980, 520, 0.7, '#ffe066', '#ff8a5c')}
      <g transform="translate(620 560)">
        <path d="M0 0 v -130 a 30 30 0 0 1 60 0" stroke="#fff" strokeWidth="22" fill="none" strokeLinecap="round" />
        <path d="M0 0 v -130 a 30 30 0 0 1 60 0" stroke="#e53935" strokeWidth="22" fill="none" strokeDasharray="18 18" strokeLinecap="butt" />
      </g>
      <path d="M0 780 C 300 720 600 790 900 750 S 1400 740 1600 770 V1000 H0Z" fill="url(#cd-hill2)" />
      <path d="M0 780 C 300 720 600 790 900 750 S 1400 740 1600 770 V800 C 1500 800 1480 840 1440 800 C 1300 790 1280 830 1240 795 C 1000 790 980 840 940 790 C 700 800 680 850 640 805 C 400 790 380 840 340 790 C 200 790 180 830 140 795 C 80 790 60 820 0 800Z" fill="#fff4f9" />
      {[[260, 900, '#a0e57a'], [520, 940, '#ffe066'], [1120, 910, '#7ad3ff'], [1400, 950, '#c9a0ff']].map(([x, y, c], i) => (
        <g key={i}><path d={`M${x - 40} ${y} Q ${x} ${y - 90} ${x + 40} ${y}Z`} fill={c} /><ellipse cx={x - 10} cy={y - 40} rx="10" ry="6" fill="#fff" opacity="0.6" /></g>
      ))}
      {sprinkles.map((s, i) => <rect key={i} x={s.x} y={s.y} width="14" height="4" rx="2" fill={s.c} transform={`rotate(${s.rot} ${s.x} ${s.y})`} />)}
    </>
  );
}

const SCENES = { sky: SkyScene, meadow: MeadowScene, ocean: OceanScene, space: SpaceScene, jungle: JungleScene, candy: CandyScene };

// Re-checks the time every minute so the scene moves from dawn to day to dusk to night on its own.
// Adding ?phase=dawn|day|dusk|night to the address previews a time of day.
const forcedPhase = () => new URLSearchParams(window.location.search).get('phase');
export function usePhase() {
  const [phase, setPhase] = useState(() => forcedPhase() || phaseOf());
  useEffect(() => {
    const id = setInterval(() => setPhase(forcedPhase() || phaseOf()), 60000);
    return () => clearInterval(id);
  }, []);
  return phase;
}

export default function KidScene({ theme = 'sky', className = 'km-scene', phase = 'day' }) {
  const Scene = SCENES[theme] || SkyScene;
  return (
    <svg className={className} viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <Defs />
      <Scene phase={phase} />
      {theme !== 'space' && <PhaseTint phase={phase} />}
    </svg>
  );
}

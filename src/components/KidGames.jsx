import { useEffect, useMemo, useRef, useState } from 'react';
import { confetti, note, play } from '../celebrate.js';
import { onPress, safeEmoji } from '../compat.js';

// A quick reward game for finishing every chore in a part of the day: one short round, picked at random.
// Everything is tap-only with big targets and almost no reading. Little kids get gentle versions;
// big kids get faster ones with a twist (a color rule, things to avoid, longer patterns). Nobody can lose.

const rand = (n) => Math.floor(Math.random() * n);
const pick = (list) => list[rand(list.length)];
const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

// Pop 10 balloons as they float up. Big kids: pop only the red ones (8), and they float faster.
function Balloons({ muted, onScore, big }) {
  const make = (i, fresh) => {
    const red = big ? Math.random() < 0.45 : false;
    return {
      id: `${i}-${Math.random()}`, left: 4 + ((i * 9.3) % 84), dur: big ? 5 + Math.random() * 2 : 7.5 + Math.random() * 3,
      delay: fresh ? 0 : -Math.random() * 6, red, hue: big ? (red ? 0 : 70 + rand(190)) : rand(360),
    };
  };
  const [balloons, setBalloons] = useState(() => Array.from({ length: big ? 12 : 10 }, (_, i) => make(i)));
  const [popped, setPopped] = useState(() => new Set());
  const [nope, setNope] = useState(null);
  const count = useRef(0);
  const pop = (b, i) => {
    if (popped.has(b.id)) return;
    if (big && !b.red) { play('step', muted); setNope(b.id); setTimeout(() => setNope(null), 400); return; }
    play('pop', muted);
    setPopped((ps) => new Set(ps).add(b.id));
    count.current += 1;
    onScore(count.current);
    if (big) setTimeout(() => setBalloons((bs) => bs.map((x) => (x.id === b.id ? make(i, true) : x))), 500);
  };
  return (
    <div className="kg-field">
      {big && <p className="kg-rule">Only <span style={{ color: '#ff4d4d' }}>red</span> ones! 🎈</p>}
      {balloons.map((b, i) => (
        <button key={b.id} type="button" className={`kg-floater kg-rise ${popped.has(b.id) ? 'gone' : ''} ${nope === b.id ? 'nope' : ''}`} aria-label={b.red ? 'Red balloon' : 'Balloon'}
          style={{ left: `${b.left}%`, animationDuration: `${b.dur}s`, animationDelay: `${b.delay}s`, filter: b.hue ? `hue-rotate(${b.hue}deg)` : undefined }}
          {...onPress(() => pop(b, i))} onAnimationIteration={() => setBalloons((bs) => bs.map((x) => (x.id === b.id ? make(i, true) : x)))}>
          {popped.has(b.id) ? '💥' : '🎈'}
        </button>
      ))}
    </div>
  );
}

// Catch 10 falling snowflakes and stars; each one caught drifts back in from the top somewhere new.
// Big kids: catch 12 stars, faster, and dodge the bombs (a bomb takes one point back, never ends the game).
function Snow({ muted, onScore, big }) {
  const make = (i) => {
    const bomb = big && Math.random() < 0.25;
    return { id: `${i}-${Math.random()}`, left: 4 + Math.random() * 84, dur: big ? 4.5 + Math.random() * 2 : 6.5 + Math.random() * 3, delay: -Math.random() * 5,
      bomb, emoji: bomb ? '💣' : pick(big ? ['⭐', '🌟'] : ['❄️', '⭐', '❄️', '🌟']) };
  };
  const [flakes, setFlakes] = useState(() => Array.from({ length: big ? 10 : 8 }, (_, i) => make(i)));
  const caught = useRef(0);
  const [sparks, setSparks] = useState([]);
  const grab = (f, e) => {
    if (f.bomb) { play('timer', muted); caught.current = Math.max(0, caught.current - 1); } else { play('ding', muted); caught.current += 1; }
    onScore(caught.current);
    const box = e.currentTarget.parentElement.getBoundingClientRect();
    const r = e.currentTarget.getBoundingClientRect();
    setSparks((s) => [...s, { id: f.id, x: r.left - box.left, y: r.top - box.top, text: f.bomb ? '💥 −1' : '+1', bad: f.bomb }]);
    setFlakes((fs) => fs.map((x) => (x.id === f.id ? { ...make(fs.indexOf(x)), delay: 0 } : x)));
  };
  return (
    <div className="kg-field">
      {big && <p className="kg-rule">Catch ⭐ — not 💣!</p>}
      {flakes.map((f) => (
        <button key={f.id} type="button" className="kg-floater kg-fall" aria-label={f.bomb ? 'Bomb' : 'Star'}
          style={{ left: `${f.left}%`, animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s` }} {...onPress((e) => grab(f, e))}
          onAnimationIteration={() => setFlakes((fs) => fs.map((x, i) => (x.id === f.id ? { ...make(i), delay: 0 } : x)))}>
          {f.emoji}
        </button>
      ))}
      {sparks.map((s) => (
        <span key={s.id} className={`kg-spark ${s.bad ? 'bad' : ''}`} style={{ left: s.x, top: s.y }} onAnimationEnd={() => setSparks((ss) => ss.filter((x) => x.id !== s.id))}>{s.text}</span>
      ))}
    </div>
  );
}

// Tap the critter when it peeks out of a hole, 8 times. Big kids: 10, faster, and don't tap the skunk (it takes a point back).
const CRITTERS = ['🐰', '🐹', '🦔', '🐸', '🐿️', '🐻'];
function Peekaboo({ muted, onScore, big }) {
  const skunkEmoji = useMemo(() => safeEmoji('🦨'), []); // older iPads have no skunk; they get a snake
  const speed = big ? 950 : 1300;
  const [at, setAt] = useState(null); // { hole, emoji, n, skunk }
  const [bonked, setBonked] = useState(null);
  const score = useRef(0);
  useEffect(() => {
    let n = 0;
    const show = () => setAt((cur) => {
      let hole = rand(6);
      if (cur && hole === cur.hole) hole = (hole + 1 + rand(5)) % 6;
      const skunk = big && n > 0 && Math.random() < 0.28;
      return { hole, emoji: skunk ? skunkEmoji : pick(CRITTERS), skunk, n: ++n };
    });
    show();
    const t = setInterval(show, speed);
    return () => clearInterval(t);
  }, [big, speed, skunkEmoji]);
  const tap = (i) => {
    if (!at || at.hole !== i || bonked === at.n) return;
    setBonked(at.n);
    if (at.skunk) { play('timer', muted); score.current = Math.max(0, score.current - 1); } else { play('pop', muted); score.current += 1; }
    onScore(score.current);
  };
  return (
    <div className="kg-holes">
      {big && <p className="kg-rule kg-rule-static">Tap the critters — not the {skunkEmoji}!</p>}
      {Array.from({ length: 6 }, (_, i) => {
        const here = at?.hole === i;
        const hit = here && bonked === at.n;
        return (
          <button key={i} type="button" className="kg-hole" {...onPress(() => tap(i))} aria-label={here ? (at.skunk ? 'Skunk' : 'Critter!') : 'Hole'}>
            {here && <span key={at.n} className={`kg-critter ${hit ? 'hit' : ''}`} style={{ animationDuration: hit ? undefined : `${speed}ms` }}>{hit ? (at.skunk ? '💨' : '😵') : at.emoji}</span>}
          </button>
        );
      })}
    </div>
  );
}

// Open presents to find the hidden star, 3 times (they shuffle after each find).
const SILLY = ['🙃', '🧦', '🐟', '🥦', '🦆', '🧸', '🍌'];
function Presents({ muted, onScore }) {
  const [round, setRound] = useState(() => ({ star: rand(6), silly: shuffle(SILLY), n: 0 }));
  const [open, setOpen] = useState(() => new Set());
  const found = useRef(0);
  const tap = (i) => {
    if (open.has(i) || open.has(round.star)) return;
    setOpen((o) => new Set(o).add(i));
    if (i !== round.star) { play('step', muted); return; }
    play('ding', muted);
    found.current += 1;
    onScore(found.current);
    if (found.current < 3) setTimeout(() => { setOpen(new Set()); setRound({ star: rand(6), silly: shuffle(SILLY), n: round.n + 1 }); }, 1000);
  };
  return (
    <div className="kg-presents">
      {Array.from({ length: 6 }, (_, i) => (
        <button key={`${round.n}-${i}`} type="button" className={`kg-present ${open.has(i) ? 'open' : ''}`} onClick={() => tap(i)} aria-label="Present">
          {open.has(i) ? (i === round.star ? '⭐' : round.silly[i]) : '🎁'}
        </button>
      ))}
    </div>
  );
}

// Big kids' version of Find the star: watch which box the star goes in, follow it while the boxes shuffle, then tap it.
// Three rounds, each with more swaps. A wrong guess shows where it was and replays the round.
function ShellGame({ muted, onScore }) {
  const BOXES = 4;
  const [round, setRound] = useState(0);
  const [slots, setSlots] = useState([0, 1, 2, 3]); // slots[box] = position
  const [star] = useState(() => rand(BOXES));
  const [phase, setPhase] = useState('show'); // 'show' | 'shuffle' | 'pick' | 'right' | 'wrong'
  const [picked, setPicked] = useState(null);
  const [try_, setTry] = useState(0);
  const timers = useRef([]);
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    setPhase('show');
    setPicked(null);
    const swaps = 4 + round * 2;
    const gap = 560 - round * 60;
    later(() => setPhase('shuffle'), 1400);
    for (let k = 0; k < swaps; k++) {
      later(() => setSlots((sl) => {
        const a = Math.random() < 0.6 ? star : rand(BOXES); // most swaps move the star, so there's something to follow
        const b = (a + 1 + rand(BOXES - 1)) % BOXES;
        const next = [...sl];
        const ia = next.indexOf(a); const ib = next.indexOf(b);
        [next[ia], next[ib]] = [next[ib], next[ia]];
        return next;
      }), 1700 + k * gap);
    }
    later(() => setPhase('pick'), 1700 + swaps * gap + 300);
  }, [round, try_]); // eslint-disable-line react-hooks/exhaustive-deps

  const tap = (box) => {
    if (phase !== 'pick') return;
    setPicked(box);
    if (box === star) {
      play('ding', muted);
      setPhase('right');
      onScore(round + 1);
      if (round < 2) later(() => setRound(round + 1), 1200);
    } else {
      play('step', muted);
      setPhase('wrong');
      later(() => setTry((t) => t + 1), 1600);
    }
  };
  const open = (box) => phase === 'show' || (phase === 'right' && box === star) || (phase === 'wrong' && (box === star || box === picked));
  return (
    <div className="kg-shell">
      <p className="kg-copy-tip">{phase === 'show' ? '👀 Watch the star…' : phase === 'shuffle' ? '🔀 Follow it!' : phase === 'pick' ? '👉 Where is it?' : phase === 'right' ? '🎉 Yes!' : '🙈 It was here! Try again'}</p>
      <div className="kg-shell-row">
        {Array.from({ length: BOXES }, (_, box) => (
          <button key={box} type="button" className={`kg-shell-box ${open(box) ? 'open' : ''}`} style={{ left: `calc(${slots[box]} * 25% + 1.5%)` }}
            onClick={() => tap(box)} aria-label="Box">
            {open(box) ? (box === star ? '⭐' : '💨') : '🎁'}
          </button>
        ))}
      </div>
    </div>
  );
}

// Flip cards to find all the matching pairs (4 pairs; big kids get 6).
const PAIRS = ['🐶', '🐱', '🦄', '🐸', '🐵', '🐧', '🦁', '🐙', '🦋', '🐢'];
function Memory({ muted, onScore, big }) {
  const cards = useMemo(() => shuffle(shuffle(PAIRS).slice(0, big ? 6 : 4).flatMap((e) => [e, e])), [big]);
  const [up, setUp] = useState([]);
  const [matched, setMatched] = useState(() => new Set());
  const tap = (i) => {
    if (up.length === 2 || up.includes(i) || matched.has(cards[i])) return;
    const next = [...up, i];
    setUp(next);
    play('step', muted);
    if (next.length < 2) return;
    if (cards[next[0]] === cards[next[1]]) {
      const m = new Set(matched).add(cards[i]);
      setTimeout(() => { setMatched(m); setUp([]); play('ding', muted); onScore(m.size); }, 350);
    } else {
      setTimeout(() => setUp([]), 900);
    }
  };
  return (
    <div className={`kg-cards ${big ? 'big' : ''}`}>
      {cards.map((e, i) => {
        const shown = up.includes(i) || matched.has(e);
        return (
          <button key={i} type="button" className={`kg-card ${shown ? 'up' : ''} ${matched.has(e) ? 'matched' : ''}`} onClick={() => tap(i)} aria-label={shown ? e : 'Card'}>
            <span className="kg-card-face">{shown ? e : '⭐'}</span>
          </button>
        );
      })}
    </div>
  );
}

// Watch the colored pads light up, then copy the pattern (3 in a row).
// Big kids: three rounds that grow from 3 to 4 to 5, a little faster.
const PADS = [['#ff5a5f', 523], ['#2f80ed', 659], ['#3fbf5f', 784], ['#ffc531', 988]];
function CopyMe({ muted, onScore, big }) {
  const full = useMemo(() => Array.from({ length: big ? 5 : 3 }, () => rand(4)), [big]);
  const [round, setRound] = useState(0);
  const seq = big ? full.slice(0, 3 + round) : full;
  const step = big ? 620 : 750;
  const [lit, setLit] = useState(null);
  const [mode, setMode] = useState('watch'); // 'watch' | 'you' | 'oops' | 'next' | 'done'
  const [pos, setPos] = useState(0);
  const timers = useRef([]);
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    if (mode !== 'watch') return;
    seq.forEach((p, i) => {
      later(() => { setLit(p); note(PADS[p][1], muted); }, 700 + i * step);
      later(() => setLit(null), 700 + i * step + step * 0.65);
    });
    later(() => { setMode('you'); setPos(0); }, 700 + seq.length * step);
  }, [mode, round]); // eslint-disable-line react-hooks/exhaustive-deps

  const tap = (p) => {
    if (mode !== 'you') return;
    setLit(p);
    later(() => setLit(null), 250);
    if (p !== seq[pos]) {
      play('step', muted);
      setMode('oops');
      later(() => setMode('watch'), 1100);
      return;
    }
    note(PADS[p][1], muted);
    if (!big) onScore(pos + 1);
    setPos(pos + 1);
    if (pos + 1 < seq.length) return;
    if (!big || round === 2) { if (big) onScore(3); setMode('done'); return; }
    onScore(round + 1);
    setMode('next');
    later(() => { setRound(round + 1); setMode('watch'); }, 1100);
  };
  return (
    <div className="kg-copy">
      <p className="kg-copy-tip">{mode === 'watch' ? (big ? `👀 Watch ${seq.length}…` : '👀 Watch…') : mode === 'you' ? '👉 Your turn!' : mode === 'oops' ? '🙈 Oops! Watch again' : mode === 'next' ? '⭐ Nice! One more…' : '🎉'}</p>
      <div className="kg-pads">
        {PADS.map(([color], p) => (
          <button key={p} type="button" className={`kg-pad ${lit === p ? 'lit' : ''}`} style={{ '--pad': color }} {...onPress(() => tap(p))} aria-label={`Pad ${p + 1}`} />
        ))}
      </div>
    </div>
  );
}

// Each game has a little-kid and a big-kid version (title, goal, and sometimes a different game).
const GAMES = [
  { id: 'balloons', icon: '🎈', little: { title: 'Pop the balloons!', goal: 10 }, big: { title: 'Pop the red balloons!', goal: 8 }, Game: Balloons },
  { id: 'snow', icon: '❄️', little: { title: 'Catch the snowflakes!', goal: 10 }, big: { title: 'Catch the stars!', goal: 12, icon: '🌟' }, Game: Snow },
  { id: 'peekaboo', icon: '🐰', little: { title: 'Tap the critters!', goal: 8 }, big: { title: 'Tap the critters!', goal: 10 }, Game: Peekaboo },
  { id: 'presents', icon: '🎁', little: { title: 'Find the star!', goal: 3 }, big: { title: 'Follow the star!', goal: 3, Game: ShellGame }, Game: Presents },
  { id: 'memory', icon: '🐶', little: { title: 'Find the pairs!', goal: 4 }, big: { title: 'Find the pairs!', goal: 6 }, Game: Memory },
  { id: 'copy', icon: '🎵', little: { title: 'Copy me!', goal: 3 }, big: { title: 'Copy me — it grows!', goal: 3 }, Game: CopyMe },
];

// Never the same game twice in a row.
let lastGame = null;
function chooseGame() {
  const forced = new URLSearchParams(window.location.search).get('kidgame'); // preview a game: ?kidgame=memory
  const g = GAMES.find((x) => x.id === forced) || pick(GAMES.filter((x) => x.id !== lastGame));
  lastGame = g.id;
  return g;
}

export default function RewardGame({ muted, onClose, level = 'little' }) {
  const big = level === 'big';
  const [game] = useState(() => {
    const g = chooseGame();
    return { ...g, ...g[big ? 'big' : 'little'] };
  });
  const [stage, setStage] = useState('intro'); // 'intro' | 'play' | 'won'
  const [score, setScore] = useState(0);
  const won = useRef(false);
  const { Game } = game;

  const onScore = (n) => {
    setScore(Math.min(n, game.goal));
    if (n >= game.goal && !won.current) {
      won.current = true;
      setTimeout(() => { setStage('won'); play('fanfare', muted); confetti({ big: true }); }, 450);
    }
  };

  return (
    <div className="kg" role="dialog" aria-label={`Game time: ${game.title}`}>
      <button type="button" className="kg-close" onClick={onClose} aria-label="Close game">✕</button>
      {stage === 'intro' && (
        <div className="kg-intro">
          <div className="kg-intro-tag">All done! Game time!</div>
          <div className="kg-intro-icon">{game.icon}</div>
          <h2>{game.title}</h2>
          <button type="button" className="km-done" onClick={() => setStage('play')}>▶ Play</button>
        </div>
      )}
      {stage === 'play' && (
        <div className="kg-play">
          <div className="kg-top">
            <h2>{game.icon} {game.title}</h2>
            <div className="kg-dots" aria-label={`${score} of ${game.goal}`}>
              {Array.from({ length: game.goal }, (_, i) => <span key={i} className={i < score ? 'on' : ''} />)}
            </div>
          </div>
          <Game muted={muted} onScore={onScore} big={big} />
        </div>
      )}
      {stage === 'won' && (
        <div className="kg-intro">
          <div className="kg-intro-icon kg-trophy">🏆</div>
          <h2>You won!</h2>
          <button type="button" className="km-done" onClick={onClose}>Yay! ✓</button>
        </div>
      )}
    </div>
  );
}

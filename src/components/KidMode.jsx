import { useEffect, useRef, useState } from 'react';
import { todayKey } from '../dates.js';
import { newId } from '../store.js';
import { confetti, play } from '../celebrate.js';
import { PRESS_EVENTS, onHold } from '../compat.js';
import KidScene, { usePhase } from './KidScenes.jsx';
import { ChorePic } from './ChorePicture.jsx';
import RewardGame from './KidGames.jsx';
import {
  AVATARS, SECTIONS, THEMES, checkKey, deadlineToday, fmtDeadline, checkedSet, choresDue, currentSection, doneDays, familyProgress, kidStyle, nextUnlock,
  earnsBySection, fmtMinutes, fmtPauseUntil, gameLevel, requestReward, rewardPause, requestTv, screenStatus, screenWindow, setScreenExtra, tvPrice, tvToday, setChoreDone, splitPicture, starBalance, starsFor, stepsDone, stickerFor, streakInfo, unlocked, weekChart,
} from '../kids.js';

const WEEK_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

// Press and hold so a kid can't leave by accident.
function HoldToExit({ onExit }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef(null);
  const start = () => {
    setHolding(true);
    timer.current = setTimeout(onExit, 1500);
  };
  const cancel = () => {
    setHolding(false);
    clearTimeout(timer.current);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button type="button" className={`km-exit ${holding ? 'holding' : ''}`} {...onHold(start, cancel)}
      onContextMenu={(e) => e.preventDefault()} onKeyDown={(e) => e.key === 'Enter' && onExit()} title="Grown-ups: press and hold to leave kid mode">
      <span className="km-exit-fill" />🔒 Hold to exit
    </button>
  );
}

// A shrinking ring that makes time visible.
function Timer({ minutes, muted }) {
  const total = minutes * 60;
  const [left, setLeft] = useState(null); // seconds left; null = not started
  const endAt = useRef(0);

  useEffect(() => {
    if (left === null || left <= 0) return;
    const id = setInterval(() => {
      const s = Math.max(0, Math.round((endAt.current - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) play('timer', muted);
    }, 250);
    return () => clearInterval(id);
  }, [left === null || left <= 0, muted]); // eslint-disable-line react-hooks/exhaustive-deps

  const startTimer = () => {
    endAt.current = Date.now() + total * 1000;
    setLeft(total);
  };
  if (left === null) return <button type="button" className="km-timer-start" onClick={startTimer}>⏱️ Start a {minutes}-minute timer</button>;

  const r = 54;
  const c = 2 * Math.PI * r;
  const frac = left / total;
  return (
    <div className={`km-timer ${left === 0 ? 'up' : ''}`}>
      <svg viewBox="0 0 120 120" width="132" height="132" aria-hidden="true">
        <circle cx="60" cy="60" r={r} className="km-timer-track" />
        <circle cx="60" cy="60" r={r} className="km-timer-ring" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} transform="rotate(-90 60 60)" />
      </svg>
      <div className="km-timer-text" role="timer" aria-live="off">
        {left === 0 ? "Time's up!" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}
      </div>
      <button type="button" className="link-btn" onClick={startTimer}>Restart</button>
    </div>
  );
}

// A "time timer" for a chore's done-by time: a red disc that shrinks as the deadline gets closer (up to an hour shown).
function DeadlineTimer({ time, muted }) {
  const [now, setNow] = useState(() => new Date());
  const rang = useRef(false);
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const due = deadlineToday(time, now);
  const secs = Math.max(0, Math.round((due - now) / 1000));
  useEffect(() => {
    if (secs === 0 && !rang.current && due - now > -5000) { rang.current = true; play('timer', muted); }
  }, [secs]); // eslint-disable-line react-hooks/exhaustive-deps

  const mins = secs / 60;
  const frac = Math.min(1, mins / 60);
  const r = 50;
  // Wedge from 12 o'clock clockwise, like a kitchen timer.
  const angle = frac * 2 * Math.PI;
  const x = 60 + r * Math.sin(angle);
  const y = 60 - r * Math.cos(angle);
  const wedge = frac >= 0.999 ? <circle cx="60" cy="60" r={r} className="km-dl-wedge" />
    : frac > 0 ? <path d={`M60 60 L60 ${60 - r} A${r} ${r} 0 ${frac > 0.5 ? 1 : 0} 1 ${x} ${y} Z`} className="km-dl-wedge" /> : null;
  const left = secs === 0 ? "Time's up!" : mins >= 60 ? `${Math.floor(mins / 60)} hr ${Math.round(mins % 60)} min` : mins >= 1 ? `${Math.ceil(mins)} min` : `${secs} sec`;
  const urgency = secs === 0 ? 'late' : mins <= 5 ? 'soon' : '';
  return (
    <div className={`km-deadline ${urgency}`}>
      <svg viewBox="0 0 120 120" width="120" height="120" aria-hidden="true">
        <circle cx="60" cy="60" r="56" className="km-dl-face" />
        {Array.from({ length: 12 }, (_, i) => (
          <line key={i} x1="60" y1="8" x2="60" y2={i % 3 ? 13 : 17} className="km-dl-tick" transform={`rotate(${i * 30} 60 60)`} />
        ))}
        {wedge}
        <circle cx="60" cy="60" r="6" className="km-dl-hub" />
      </svg>
      <div className="km-dl-text">
        <span className="km-dl-by">⏰ Done by {fmtDeadline(time)}</span>
        <strong>{secs === 0 ? left : `${left} left`}</strong>
      </div>
    </div>
  );
}

function FamilyGoal({ state }) {
  const goal = familyProgress(state);
  if (!goal) return null;
  return (
    <div className={`km-family ${goal.reached ? 'reached' : ''}`}>
      <div className="km-family-head">
        <span>👨‍👩‍👧‍👦 Family goal: <strong>{goal.reward}</strong></span>
        <span>{goal.reached ? '🎉 We did it!' : `${goal.done} / ${goal.target} ⭐ parts of the day`}</span>
      </div>
      <div className="km-bar"><span style={{ width: `${(goal.done / goal.target) * 100}%` }} /></div>
    </div>
  );
}

function Picker({ kid, days, update, onClose, phase }) {
  const patch = (p) => update('kids', (ks) => ks.map((k) => (k.id === kid.id ? { ...k, ...p } : k)));
  return (
    <div className="km-sheet" role="dialog" aria-label="Pick your look">
      <div className="km-sheet-head"><h2>Pick your buddy</h2><button className="km-close" onClick={onClose} aria-label="Close">✕</button></div>
      <div className="km-avatars">
        {AVATARS.map(([emoji, at]) => {
          const open = unlocked(kid, days, at);
          return (
            <button key={emoji} type="button" disabled={!open} className={kid.avatar === emoji ? 'on' : ''} onClick={() => patch({ avatar: emoji })}
              title={open ? undefined : `Unlocks after ${at} great days`}>
              <span className={open ? '' : 'locked'}>{emoji}</span>
              {!open && <small>🔒 {at}</small>}
            </button>
          );
        })}
      </div>
      <h2>Pick your world</h2>
      <div className="km-themes">
        {THEMES.map((t) => {
          const open = unlocked(kid, days, t.at);
          return (
            <button key={t.id} type="button" disabled={!open} className={`theme-${t.id} ${(kid.theme || 'sky') === t.id ? 'on' : ''}`} onClick={() => patch({ theme: t.id })}>
              <KidScene theme={t.id} className="km-theme-thumb" phase={phase} />
              <span className="km-theme-label">{open ? t.emoji : '🔒'} {t.name}{!open && <small> · {t.at}</small>}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Shop({ state, update, kid, available, onClose, muted }) {
  const rewards = state.rewards || [];
  const pending = (state.starLedger || []).filter((l) => l.kidId === kid.id && l.type === 'redeem' && l.status === 'pending');
  const patchKid = (p) => update('kids', (ks) => ks.map((k) => (k.id === kid.id ? { ...k, ...p } : k)));
  return (
    <div className="km-sheet" role="dialog" aria-label="Reward shop">
      <div className="km-sheet-head"><h2>🎁 Reward shop</h2><span className="km-stars-big">⭐ {available}</span><button className="km-close" onClick={onClose} aria-label="Close">✕</button></div>
      {pending.length > 0 && (
        <p className="km-waiting">⏳ Waiting for a grown-up: {pending.map((p) => p.label).join(', ')}</p>
      )}
      {rewards.length === 0 ? <p className="km-hint">Ask a grown-up to add some rewards!</p> : (
        <div className="km-rewards">
          {[...rewards].sort((a, b) => !!rewardPause(a, kid.id) - !!rewardPause(b, kid.id) || a.cost - b.cost).map((r) => {
            const pause = rewardPause(r, kid.id);
            const can = !pause && available >= r.cost;
            const goal = kid.goalRewardId === r.id;
            return (
              <div key={r.id} className={`km-reward ${can ? 'can' : ''} ${goal ? 'goal' : ''} ${pause ? 'paused' : ''}`}>
                <span className="km-reward-emoji">{r.emoji}</span>
                <span className="km-reward-name">{r.name}</span>
                <span className="km-reward-cost">⭐ {r.cost}</span>
                {pause ? (
                  <span className="km-reward-paused">⏸ Paused {fmtPauseUntil(pause.until)}</span>
                ) : can ? (
                  <button type="button" className="km-btn" onClick={() => { requestReward(update, kid.id, r); play('coin', muted); confetti({ pieces: 24 }); }}>I want this!</button>
                ) : (
                  <button type="button" className="km-btn ghost" onClick={() => patchKid({ goalRewardId: goal ? null : r.id })}>{goal ? '🎯 My goal' : 'Make it my goal'}</button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Re-render once a minute, so the screen time card closes on time even if nothing else changes.
function useMinuteTick() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 60 * 1000);
    return () => clearInterval(id);
  }, []);
}

// "Want to watch a show?": chores so far come first (no skipping). Then tidying up makes it free, or stars buy it (a grown-up approves).
function TvButton({ state, kid, today, checked, onOpen }) {
  useMinuteTick();
  const st = screenStatus(state, kid.id, today, checked);
  const left = st.chores.filter((x) => !x.done).length;
  const sub = st.closed ? 'All done for today. See you tomorrow! 🌙'
    : left ? `${left} chore${left === 1 ? '' : 's'} to finish first` : st.free ? "It's free! Tap here" : 'Tidy up for free, or use ⭐';
  return (
    <button type="button" className={`km-tv-btn ${left === 0 && !st.closed ? 'ready' : ''}`} onClick={onOpen}>
      <span className="km-tv-icon">📺</span>
      <span className="km-tv-text"><strong>Want to watch a show?</strong><small>{sub}</small></span>
    </button>
  );
}

function TvSheet({ state, update, kid, today, checked, available, muted, onClose }) {
  useMinuteTick();
  const st = screenStatus(state, kid.id, today, checked);
  const left = st.chores.filter((x) => !x.done);
  const price = tvPrice(state);
  const usesStars = kidStyle(kid) === 'stars';
  const { approved, pending } = tvToday(state, kid.id, today);
  const win = screenWindow(state);
  const offAt = fmtDeadline(win.screensOff);
  const lastAt = fmtDeadline(price.lastStart);
  // Only blocks that are over before screens go off.
  const blocks = [1, 2, 3].filter((n) => price.minutes * n <= win.minutesLeft);
  const buy = (blocks) => { requestTv(state, update, kid.id, today, blocks); play('coin', muted); confetti({ pieces: 30 }); };
  const tick = (item, done) => {
    setScreenExtra(update, kid.id, today, st.section, item, done);
    if (done) { play('ding', muted); if (st.choresDone && st.extras.filter((x) => !x.done).length === 1) confetti({ big: true }); }
  };
  return (
    <div className="km-sheet km-tv" role="dialog" aria-label="Want to watch a show?">
      <div className="km-sheet-head"><h2>📺 Want to watch a show?</h2>{usesStars && <span className="km-stars-big">⭐ {available}</span>}<button className="km-close" onClick={onClose} aria-label="Close">✕</button></div>

      {st.closed ? (
        <>
          <div className="km-tv-closed">🌙 No more shows today.{offAt && ` The TV goes off at ${offAt}.`}</div>
          <p className="km-hint">{lastAt ? `Shows have to start before ${lastAt}.` : ''} Your stars are saved for tomorrow! ⭐</p>
        </>
      ) : (<>
      {lastAt && <p className="km-tv-deadline">⏰ Shows have to start before {lastAt}{offAt && ` (TV off at ${offAt})`}.</p>}
      <p className="km-tv-first">{left.length ? '1️⃣ First, finish your chores:' : `1️⃣ Chores so far: all done! ✓`}</p>
      {left.length > 0 && (
        <ul className="km-tv-list">
          {left.map(({ chore }) => (
            <li key={chore.id}><span className="km-tv-check" /><ChorePic chore={chore} className="km-tv-pic" fallback="⭐" /><span>{splitPicture(chore.name).label}</span></li>
          ))}
        </ul>
      )}

      <div className={`km-tv-step ${st.choresDone ? '' : 'later'}`}>
        <p className="km-tv-first">2️⃣ Tidy up to watch a show for <span className="km-free">FREE</span>:</p>
        <ul className="km-tv-list">
          {st.extras.map(({ item, done }) => (
            <li key={item} className={done ? 'done' : ''}>
              <button type="button" className="km-tv-tick" onClick={() => tick(item, !done)} disabled={!st.choresDone} aria-pressed={done} aria-label={item}>
                <span className="km-tv-check">{done ? '✓' : ''}</span><span>{item}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      {(approved > 0 || pending > 0) && (
        <p className="km-waiting">{approved > 0 && `✅ Bought today: ${fmtMinutes(approved)}`}{approved > 0 && pending > 0 && ' · '}{pending > 0 && `⏳ Waiting for a grown-up: ${fmtMinutes(pending)}`}</p>
      )}

      {!st.choresDone ? (
        <p className="km-hint">🔒 Stars can't skip chores. Finish them first!</p>
      ) : st.free ? (
        <div className="km-tv-free">🎉 You can watch a show for free{offAt ? ` until ${offAt}` : ''}! Go tell a grown-up.</div>
      ) : usesStars ? (
        <div className="km-tv-buy">
          <p className="km-tv-or">Don't want to tidy up? Use your stars:</p>
          {blocks.length === 0 && <p className="km-hint">Not enough time for a show before the TV goes off. Tidying up is free!</p>}
          {blocks.map((n) => {
            const cost = price.stars * n;
            return (
              <button key={n} type="button" className="km-btn" disabled={available < cost} onClick={() => buy(n)}>
                {fmtMinutes(price.minutes * n)}<small>⭐ {cost}</small>
              </button>
            );
          })}
          {blocks.length > 0 && available < price.stars && <p className="km-hint">Not enough stars. Tidying up is free!</p>}
        </div>
      ) : null}
      </>)}
    </div>
  );
}

// "First this, then that": the reward they're working toward, right beside the chores.
function GoalBar({ state, kid, available, onShop }) {
  const reward = (state.rewards || []).find((r) => r.id === kid.goalRewardId);
  if (!reward) return <button type="button" className="km-goal empty" onClick={onShop}>🎯 Pick a reward to work toward</button>;
  const pause = rewardPause(reward, kid.id);
  const can = !pause && available >= reward.cost;
  return (
    <button type="button" className={`km-goal ${can ? 'can' : ''}`} onClick={onShop}>
      <span className="km-goal-emoji">{reward.emoji}</span>
      <span className="km-goal-text">
        <span>{pause ? <><strong>{reward.name}</strong> is paused {fmtPauseUntil(pause.until)}. Keep saving your stars!</> : can ? <><strong>You can get {reward.name}!</strong> Tap to pick it.</> : <>Working toward <strong>{reward.name}</strong>: {reward.cost - available} more ⭐</>}</span>
        <span className="km-bar"><span style={{ width: `${Math.min(1, available / reward.cost) * 100}%` }} /></span>
      </span>
    </button>
  );
}

function StarsBody({ state, update, kid, today, section, due, checked, muted, available, openShop, onSectionDone, extras }) {
  const [focusId, setFocusId] = useState(null);
  const [float, setFloat] = useState(null); // "+2 ⭐" bubble
  const doneBtn = useRef(null);
  const bySection = earnsBySection(kid);
  const left = due.filter((c) => !checked.has(checkKey(c.id, today)));
  const done = due.filter((c) => checked.has(checkKey(c.id, today)));
  const current = left.find((c) => c.id === focusId) || left[0];
  const steps = current?.steps?.filter((s) => s.trim()) || [];
  const stepSet = current ? stepsDone(state, current.id, today) : new Set();
  const stepIndex = steps.findIndex((_, i) => !stepSet.has(i));

  function finish(chore) {
    const rect = doneBtn.current?.getBoundingClientRect();
    setChoreDone(state, update, chore, today, true);
    setFocusId(null);
    if (left.length === 1) {
      play('fanfare', muted);
      confetti({ big: true });
      onSectionDone();
    } else {
      play('ding', muted);
      confetti(rect ? { x: rect.left + rect.width / 2, y: rect.top } : {});
    }
    if (!bySection) setFloat({ id: newId(), text: `+${starsFor(chore)} ⭐` });
    else if (left.length === 1) setFloat({ id: newId(), text: '+1 ⭐' });
  }

  function doStep(i) {
    if (i === steps.length - 1 && steps.every((_, j) => j === i || stepSet.has(j))) return finish(current);
    update('stepChecks', (ss) => [...(ss || []), { choreId: current.id, date: today, step: i }]);
    play('step', muted);
  }

  return (
    <>
      <div className="km-progress">
        <div className="km-track">
          <span className="km-rocket" style={{ left: `calc(${due.length ? (done.length / due.length) * 100 : 0}% - 18px)` }}>🚀</span>
        </div>
        <span className="km-count">{done.length} of {due.length}</span>
      </div>

      {float && <span key={float.id} className="km-float" onAnimationEnd={() => setFloat(null)}>{float.text}</span>}

      {/* Sideways on a tablet: the chore card on the left, everything else on the right. Upright, the wrappers vanish. */}
      <div className="km-cols">
      <div className="km-col-main">
      {!current ? (
        <div className="km-card km-alldone">
          <div className="km-big-emoji">🏆</div>
          <h2>All done!</h2>
          <p>You finished every {SECTIONS.find(([id]) => id === section)[1].replace(/^\S+\s/, '').toLowerCase()} chore. Amazing!</p>
        </div>
      ) : (
        <div className="km-card">
          {(() => {
            const { label } = splitPicture(current.name);
            return (
              <>
                <ChorePic chore={current} className="km-big-emoji" />
                <h2 className="km-chore-name">{label}</h2>
                <div className="km-earn">{!bySection ? `Earn ${starsFor(current)} ⭐` : left.length === 1 ? 'Last one! Earn 1 ⭐' : `Finish all ${left.length} to earn 1 ⭐`}</div>
              </>
            );
          })()}
          {steps.length > 0 && (
            <ol className="km-steps">
              {steps.map((s, i) => (
                <li key={i} className={stepSet.has(i) ? 'done' : i === stepIndex ? 'now' : 'later'}>
                  <span className="km-step-mark">{stepSet.has(i) ? '✓' : i + 1}</span>{s}
                </li>
              ))}
            </ol>
          )}
          {current.deadline && <DeadlineTimer key={`dl-${current.id}`} time={current.deadline} muted={muted} />}
          {current.minutes > 0 && <Timer key={current.id} minutes={current.minutes} muted={muted} />}
          {steps.length > 0 ? (
            <button ref={doneBtn} type="button" className="km-done" onClick={() => (stepIndex < 0 ? finish(current) : doStep(stepIndex))}>
              {stepIndex < 0 || stepIndex === steps.length - 1 ? '✓ All done!' : `✓ Done with step ${stepIndex + 1}`}
            </button>
          ) : (
            <button ref={doneBtn} type="button" className="km-done" onClick={() => finish(current)}>✓ I did it!</button>
          )}
        </div>
      )}
      </div>

      <div className="km-col-side">
      {left.length > 1 && (
        <div className="km-choose">
          <span className="km-label">Or pick a different one:</span>
          <div className="km-tiles small">
            {left.filter((c) => c !== current).map((c) => {
              const { label } = splitPicture(c.name);
              return (
                <button key={c.id} type="button" className="km-tile" onClick={() => setFocusId(c.id)}>
                  <ChorePic chore={c} className="km-tile-pic" fallback="⭐" /><span>{label}</span>
                  {c.deadline && <span className="km-tile-due">⏰ {fmtDeadline(c.deadline)}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {done.length > 0 && (
        <div className="km-choose">
          <span className="km-label">Done:</span>
          <div className="km-tiles small">
            {done.map((c) => {
              const { label } = splitPicture(c.name);
              return (
                <span key={c.id} className="km-tile done">
                  <ChorePic chore={c} className="km-tile-pic" fallback="⭐" /><span>{label}</span>
                  <button type="button" className="km-undo" title="Oops, not done yet" aria-label={`Undo ${label}`}
                    onClick={() => setChoreDone(state, update, c, today, false)}>↩</button>
                </span>
              );
            })}
          </div>
        </div>
      )}

      <GoalBar state={state} kid={kid} available={available} onShop={openShop} />
      {extras}
      </div>
      </div>
    </>
  );
}

// The gold star that pops onto a little kid's finished chore, with twinkling sparkles around it.
const SPARKLES = [[-38, -30, 0], [40, -36, 0.4], [48, 22, 0.8], [-44, 30, 1.2], [4, -56, 0.6], [-6, 54, 1]];
function SparkleStar() {
  return (
    <span className="km-star-done" aria-hidden="true">
      <svg className="km-star" viewBox="0 0 100 100" width="120" height="120">
        <defs>
          <linearGradient id="km-star-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff3a0" /><stop offset="0.45" stopColor="#ffd23f" /><stop offset="1" stopColor="#f5a300" /></linearGradient>
        </defs>
        <path d="M50 5 L62 36 L95 38 L69 59 L78 92 L50 73 L22 92 L31 59 L5 38 L38 36 Z" fill="url(#km-star-gold)" stroke="#e59400" strokeWidth="3" strokeLinejoin="round" />
        <path d="M50 16 L57 37 L40 38 Z" fill="#fff" opacity="0.55" />
        <circle cx="40" cy="52" r="4" fill="#5a3a00" /><circle cx="60" cy="52" r="4" fill="#5a3a00" />
        <path d="M42 62 Q50 70 58 62" stroke="#5a3a00" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      </svg>
      {SPARKLES.map(([x, y, delay], i) => (
        <span key={i} className="km-sparkle" style={{ '--x': `${x}px`, '--y': `${y}px`, animationDelay: `${0.35 + delay}s` }}>✦</span>
      ))}
    </span>
  );
}

function StickersBody({ state, update, kid, today, due, checked, muted, onSectionDone }) {
  const left = due.filter((c) => !checked.has(checkKey(c.id, today)));
  const week = weekChart(state, kid.id, checked);

  function tap(chore, e) {
    if (checked.has(checkKey(chore.id, today))) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setChoreDone(state, update, chore, today, true);
    if (left.length === 1) {
      play('fanfare', muted);
      confetti({ big: true });
      onSectionDone();
    } else {
      play('pop', muted);
      confetti({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, pieces: 24 });
    }
  }

  return (
    <>
      {due.length > 0 && left.length === 0 && (
        <div className="km-card km-alldone"><div className="km-big-emoji">🌈</div><h2>All done! Hooray!</h2></div>
      )}
      <div className="km-tiles big">
        {due.map((c) => {
          const done = checked.has(checkKey(c.id, today));
          const { label } = splitPicture(c.name);
          return (
            <button key={c.id} type="button" className={`km-tile ${done ? 'done' : ''}`} onClick={(e) => tap(c, e)} aria-pressed={done} aria-label={`${label}${done ? ', done' : ''}`}>
              <ChorePic chore={c} className="km-tile-pic" fallback="⭐" />
              <span className="km-tile-label">{label}</span>
              {c.deadline && !done && <span className="km-tile-due">⏰ {fmtDeadline(c.deadline)}</span>}
              {done && <SparkleStar />}
            </button>
          );
        })}
      </div>
      <div className="km-week" aria-label="This week's stickers">
        {week.map((d) => (
          <div key={d.key} className={`km-week-day ${d.key === today ? 'today' : ''}`}>
            <span className="km-week-letter">{WEEK_LETTERS[d.date.getDay()]}</span>
            <span className="km-week-sticker">{d.result === 'done' ? stickerFor(kid.id, d.key) : d.result === 'future' ? '' : '·'}</span>
          </div>
        ))}
      </div>
    </>
  );
}

// The kid's name opens a menu of every kid (with their buddy) to switch who's using kid mode.
function KidSwitcher({ kids, kid, onSwitch }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const close = (e) => (e.type === 'keydown' ? e.key === 'Escape' : !box.current?.contains(e.target)) && setOpen(false);
    PRESS_EVENTS.forEach((ev) => document.addEventListener(ev, close));
    document.addEventListener('keydown', close);
    return () => {
      PRESS_EVENTS.forEach((ev) => document.removeEventListener(ev, close));
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  if (kids.length < 2) return <div className="km-name">{kid.name}</div>;
  return (
    <div className="km-switcher" ref={box}>
      <button type="button" className="km-name km-name-btn" onClick={() => setOpen(!open)} aria-haspopup="listbox" aria-expanded={open} title="Switch kid">
        {kid.name} <span className="km-caret">▾</span>
      </button>
      {open && (
        <ul className="km-switch-menu" role="listbox" aria-label="Who's using kid mode">
          {kids.map((k) => (
            <li key={k.id}>
              <button type="button" role="option" aria-selected={k.id === kid.id} className={k.id === kid.id ? 'on' : ''}
                onClick={() => { setOpen(false); if (k.id !== kid.id) onSwitch(k.id); }}>
                <span className="km-switch-avatar">{k.avatar || '🙂'}</span>
                <span className="km-switch-name">{k.name}</span>
                {k.id === kid.id && <span className="km-switch-check">✓</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Parts of the day that already earned their game while this page is open (so undo + redo doesn't earn another).
const gamesPlayed = new Set();

export default function KidMode({ state, update, kid, onExit, onSwitch }) {
  const [section, setSection] = useState(currentSection);
  const [sheet, setSheet] = useState(null); // 'shop' | 'look' | 'tv' | null
  const [game, setGame] = useState(() => new URLSearchParams(window.location.search).has('kidgame'));
  const gameTimer = useRef(null);
  const phase = usePhase();
  const today = todayKey();
  const checked = checkedSet(state);
  const style = kidStyle(kid);
  const muted = Boolean(kid.muted);
  const due = choresDue(state.chores, kid.id, today, section);
  const { available } = starBalance(state, kid.id);
  const { streak, paused } = streakInfo(state, kid.id, checked);
  const days = doneDays(state, kid.id, checked);
  const next = nextUnlock(kid, days);
  const sectionsWithChores = SECTIONS.filter(([id]) => choresDue(state.chores, kid.id, today, id).length);

  // Kid mode covers the page; go full screen too when the browser allows it.
  useEffect(() => {
    document.body.classList.add('km-open');
    document.documentElement.requestFullscreen?.().catch(() => {});
    return () => {
      document.body.classList.remove('km-open');
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, []);

  // Switching kids closes any open sheet; the chore card starts fresh for the new kid.
  useEffect(() => setSheet(null), [kid.id]);

  // Finishing a whole part of the day earns one quick game (once per part of the day, after the confetti settles).
  useEffect(() => () => clearTimeout(gameTimer.current), []);
  const onSectionDone = () => {
    const k = `${kid.id}|${today}|${section}`;
    if (gamesPlayed.has(k)) return;
    gamesPlayed.add(k);
    gameTimer.current = setTimeout(() => setGame(true), 1600);
  };

  const patchKid = (p) => update('kids', (ks) => ks.map((k) => (k.id === kid.id ? { ...k, ...p } : k)));
  const sectionLeft = (id) => choresDue(state.chores, kid.id, today, id).filter((c) => !checked.has(checkKey(c.id, today))).length;

  const extras = (
    <>
      <TvButton state={state} kid={kid} today={today} checked={checked} onOpen={() => setSheet('tv')} />
      <FamilyGoal state={state} />
      {next && <p className="km-unlock">{next.at - days} more great day{next.at - days === 1 ? '' : 's'} to unlock {next.label}</p>}
    </>
  );

  return (
    <div className={`km theme-${kid.theme || 'sky'} km-${style}`}>
      <KidScene theme={kid.theme || 'sky'} phase={phase} />
      <header className="km-head">
        <button type="button" className="km-avatar" onClick={() => setSheet('look')} title="Change your buddy">{kid.avatar || '🙂'}</button>
        <KidSwitcher kids={state.kids} kid={kid} onSwitch={onSwitch} />
        {style === 'stars' && <button type="button" className="km-pill" onClick={() => setSheet('shop')} title="Reward shop">⭐ {available}</button>}
        {streak > 0 && (
          <span className="km-pill" title={paused ? 'Your streak is paused. Have a great day today to keep it going!' : 'Great days in a row'}>
            🔥 {streak}{paused ? ' ⏸' : ''}
          </span>
        )}
        <span className="km-spacer" />
        <button type="button" className="km-icon" onClick={() => patchKid({ muted: !muted })} aria-label={muted ? 'Turn sound on' : 'Turn sound off'}>{muted ? '🔇' : '🔊'}</button>
        <HoldToExit onExit={onExit} />
      </header>

      <div className="km-sections" role="group" aria-label="Time of day">
        {(sectionsWithChores.length ? sectionsWithChores : SECTIONS).map(([id, label]) => (
          <button key={id} type="button" className={section === id ? 'on' : ''} aria-pressed={section === id} onClick={() => setSection(id)}>
            {label}{sectionLeft(id) === 0 && choresDue(state.chores, kid.id, today, id).length > 0 && ' ✓'}
          </button>
        ))}
      </div>

      <main className="km-main">
        {due.length === 0 ? (
          <div className="km-card km-alldone"><div className="km-big-emoji">😎</div><h2>Nothing to do right now!</h2></div>
        ) : style === 'stars' ? (
          <StarsBody key={`${kid.id}-${section}`} state={state} update={update} kid={kid} today={today} section={section} due={due} checked={checked} muted={muted}
            available={available} openShop={() => setSheet('shop')} onSectionDone={onSectionDone} extras={extras} />
        ) : (
          <StickersBody state={state} update={update} kid={kid} today={today} due={due} checked={checked} muted={muted} onSectionDone={onSectionDone} />
        )}
        {!(due.length > 0 && style === 'stars') && extras}
      </main>

      {sheet && <div className="km-scrim" onClick={() => setSheet(null)} />}
      {sheet === 'shop' && <Shop state={state} update={update} kid={kid} available={available} muted={muted} onClose={() => setSheet(null)} />}
      {game && <RewardGame key={kid.id} muted={muted} level={gameLevel(kid)} onClose={() => setGame(false)} />}
      {sheet === 'tv' && <TvSheet state={state} update={update} kid={kid} today={today} checked={checked} available={available} muted={muted} onClose={() => setSheet(null)} />}
      {sheet === 'look' && <Picker kid={kid} days={days} update={update} phase={phase} onClose={() => setSheet(null)} />}
    </div>
  );
}


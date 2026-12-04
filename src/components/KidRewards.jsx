import { Fragment, useState } from 'react';
import { newId } from '../store.js';
import { addDays, todayKey, toKey } from '../dates.js';
import { activePauses, choreStart, familyProgress, fmtPauseUntil, kidStyle, screenExtras, starBalance, tvPrice } from '../kids.js';

// A number box that can be cleared while typing. The number is saved when you leave the box (or press Enter);
// if it's left empty or below `min`, it goes back to what it was (or, with `emptyValue`, empty means that).
function NumberField({ value, min = 0, emptyValue, onCommit, ...props }) {
  const [draft, setDraft] = useState(null); // null = not editing, show the saved value
  const commit = () => {
    if (draft === null) return;
    if (draft === '' && emptyValue !== undefined) { if (emptyValue !== value) onCommit(emptyValue); setDraft(null); return; }
    const n = Math.round(Number(draft));
    if (draft !== '' && Number.isFinite(n) && n >= min && n !== value) onCommit(n);
    setDraft(null);
  };
  return (
    <input {...props} inputMode="numeric" value={draft ?? (value ?? '')}
      onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ''))}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setDraft(null); e.currentTarget.blur(); } }} />
  );
}

const PAUSE_FOR = [['0', 'Today'], ['2', '3 days'], ['6', '1 week'], ['manual', 'Until I turn it back on']];

// Pause one reward for everyone or one kid: it stays in the shop, greyed out, so they know it's coming back.
function RewardPause({ reward, kids, update, onDone }) {
  const [who, setWho] = useState('all');
  const [len, setLen] = useState('0');
  const pause = () => {
    const today = todayKey();
    const until = len === 'manual' ? 'manual' : toKey(addDays(new Date(), Number(len)));
    update('rewards', (rs) => rs.map((r) => {
      if (r.id !== reward.id) return r;
      const kept = Object.fromEntries(Object.entries(r.paused || {}).filter(([, u]) => u === 'manual' || u >= today));
      return { ...r, paused: { ...kept, [who]: until } };
    }));
    onDone();
  };
  return (
    <li className="reward-pause-form">
      <span className="muted">Pause for</span>
      <select value={who} onChange={(e) => setWho(e.target.value)} aria-label="Pause for who">
        <option value="all">Everyone</option>
        {kids.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
      </select>
      <select value={len} onChange={(e) => setLen(e.target.value)} aria-label="Pause how long">
        {PAUSE_FOR.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <button className="btn primary" type="button" onClick={pause}>Pause</button>
      <button className="btn" type="button" onClick={onDone}>Cancel</button>
    </li>
  );
}

// The grown-up side of stars: approve reward requests, keep the shop fresh, give bonus stars, set the family goal.
export default function KidRewards({ state, update }) {
  const { kids } = state;
  const rewards = state.rewards || [];
  const ledger = state.starLedger || [];
  const pending = ledger.filter((l) => l.type === 'redeem' && l.status === 'pending');
  const kidName = (id) => kids.find((k) => k.id === id)?.name ?? '';
  const goal = (state.familyGoals || [])[0] || { id: 'family', target: 0, reward: '' };
  const progress = familyProgress(state);
  const [emoji, setEmoji] = useState('🎁');
  const [name, setName] = useState('');
  const [cost, setCost] = useState('10');
  const [pausing, setPausing] = useState(null); // reward id with the pause form open
  const resume = (id, who) => update('rewards', (rs) => rs.map((r) => {
    if (r.id !== id) return r;
    const { [who]: _, ...rest } = r.paused || {};
    return { ...r, paused: rest };
  }));
  const starKids = kids.filter((k) => kidStyle(k) === 'stars');

  const decide = (id, status) => update('starLedger', (ls) => (status ? ls.map((l) => (l.id === id ? { ...l, status, decidedAt: Date.now() } : l)) : ls.filter((l) => l.id !== id)));
  const patchReward = (id, p) => update('rewards', (rs) => rs.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const setGoal = (p) => update('familyGoals', () => [{ ...goal, ...p }]);
  const [extra, setExtra] = useState('');
  const patchSettings = (p) => update('choreSettings', () => [{ ...((state.choreSettings || [])[0] || { id: 'settings' }), ...p }]);
  const setExtras = (list) => patchSettings({ screenExtras: list });
  const setTv = (p) => update('choreSettings', () => { const cur = (state.choreSettings || [])[0] || { id: 'settings' }; return [{ ...cur, tv: { ...tvPrice(state), ...p } }]; });
  const bonus = (kidId) => update('starLedger', (ls) => [...(ls || []), { id: newId(), kidId, type: 'bonus', amount: 1, label: 'Bonus from a grown-up', at: Date.now() }]);

  function addReward(e) {
    e.preventDefault();
    const c = Math.max(1, Math.round(Number(cost)) || 0);
    if (!name.trim()) return;
    update('rewards', (rs) => [...(rs || []), { id: newId(), emoji: emoji.trim() || '🎁', name: name.trim(), cost: c }]);
    setName('');
  }

  const history = ledger.filter((l) => l.type !== 'earn' && l.status !== 'pending' && (l.date || toKey(new Date(l.at))) >= choreStart(state)).sort((a, b) => b.at - a.at).slice(0, 8);

  return (
    <div className="panel rewards-panel">
      <div className="panel-head"><h2>⭐ Stars &amp; rewards</h2></div>

      {pending.length > 0 && (
        <div className="reward-requests">
          <h3>Waiting for you</h3>
          {pending.map((l) => (
            <div key={l.id} className="reward-request">
              <span><strong>{kidName(l.kidId)}</strong> wants {l.label} <span className="muted">(⭐ {l.amount})</span></span>
              <button className="btn primary" onClick={() => decide(l.id, 'approved')}>Approve</button>
              <button className="btn" onClick={() => decide(l.id, null)} title="The stars go back to them">Not now</button>
            </div>
          ))}
        </div>
      )}

      {starKids.length > 0 && (
        <div className="star-balances">
          {starKids.map((k) => {
            const b = starBalance(state, k.id);
            return (
              <div key={k.id} className="star-balance">
                <span>{k.avatar || '🙂'} {k.name}</span>
                <strong>⭐ {b.available}</strong>
                <button className="link-btn" onClick={() => bonus(k.id)} title="Give a bonus star for great effort">+1 bonus</button>
              </div>
            );
          })}
        </div>
      )}

      <div>
        <h3>Reward shop</h3>
        <p className="hint">Small rewards they can get the same day matter most. Swap them out every few weeks to keep it fresh. ⏸ pauses one for a while without deleting it.</p>
        <ul className="reward-list">
          {[...rewards].sort((a, b) => a.cost - b.cost).map((r) => (
            <Fragment key={r.id}>
            <li className={activePauses(r).length ? 'reward-paused' : ''}>
              <input className="plain reward-emoji" value={r.emoji} onChange={(e) => patchReward(r.id, { emoji: e.target.value })} aria-label="Reward emoji" />
              <input className="plain grow" value={r.name} onChange={(e) => patchReward(r.id, { name: e.target.value })} aria-label="Reward name" />
              <span className="muted">⭐</span>
              <NumberField className="plain reward-cost" value={r.cost} min={1} onCommit={(n) => patchReward(r.id, { cost: n })} aria-label={`Stars for ${r.name}`} />
              <button className="icon-btn subtle" aria-label={`Pause ${r.name}`} title="Pause this reward for a while"
                onClick={() => setPausing(pausing === r.id ? null : r.id)}>⏸</button>
              <button className="icon-btn subtle" aria-label={`Remove ${r.name}`} title="Remove"
                onClick={() => update('rewards', (rs) => rs.filter((x) => x.id !== r.id))}>×</button>
            </li>
            {activePauses(r).map(([who, until]) => (
              <li key={who} className="reward-pause-note">
                <span>⏸ Paused for {who === 'all' ? 'everyone' : kidName(who)} {fmtPauseUntil(until)}</span>
                <button className="link-btn" type="button" onClick={() => resume(r.id, who)}>Turn back on</button>
              </li>
            ))}
            {pausing === r.id && <RewardPause reward={r} kids={kids} update={update} onDone={() => setPausing(null)} />}
            </Fragment>
          ))}
        </ul>
        <form className="add-reward" onSubmit={addReward}>
          <input className="reward-emoji" value={emoji} onChange={(e) => setEmoji(e.target.value)} aria-label="New reward emoji" />
          <input className="grow" value={name} onChange={(e) => setName(e.target.value)} placeholder="Add a reward…" aria-label="New reward" />
          <input className="reward-cost" inputMode="numeric" value={cost} onChange={(e) => setCost(e.target.value)} aria-label="Stars it costs" />
          <button className="btn primary" type="submit">Add</button>
        </form>
      </div>

      <div>
        <h3>Family goal this week</h3>
        <p className="hint">Each part of the day either kid finishes (every chore in Morning, After School or Evening) counts, so they're on the same team. Up to 42 a week with two kids.</p>
        <div className="family-goal-edit">
          <input className="grow" value={goal.reward} onChange={(e) => setGoal({ reward: e.target.value })} placeholder="e.g. 🍕 Pizza night" aria-label="Family goal reward" />
          <NumberField className="reward-cost" value={goal.target || ''} min={0} emptyValue={0} onCommit={(n) => setGoal({ target: n })}
            placeholder="30" aria-label="Parts of the day needed" />
          <span className="muted">parts of the day</span>
        </div>
        {progress && (
          <div className="family-goal-progress">
            <div className="km-bar"><span style={{ width: `${(progress.done / progress.target) * 100}%` }} /></div>
            <span className="muted">{progress.reached ? '🎉 Reached this week!' : `${progress.done} of ${progress.target} done this week${progress.target !== goal.target ? ' (special target this week)' : ''}`}</span>
          </div>
        )}
      </div>

      <div>
        <h3>📺 Screen time</h3>
        <p className="hint">Every chore from the parts of the day so far has to be done first (stars can't skip those). Then these tidy-ups make screen time free; kids check them off once each part of the day. Or they can skip the tidy-ups and spend stars, which you approve here.</p>
        <ul className="reward-list">
          {screenExtras(state).map((item, i) => (
            <li key={i}>
              <input className="plain grow" value={item} onChange={(e) => setExtras(screenExtras(state).map((x, j) => (j === i ? e.target.value : x)))} aria-label="Tidy-up" />
              <button className="icon-btn subtle" aria-label={`Remove ${item}`} title="Remove" onClick={() => setExtras(screenExtras(state).filter((_, j) => j !== i))}>×</button>
            </li>
          ))}
        </ul>
        <form className="add-reward" onSubmit={(e) => { e.preventDefault(); if (extra.trim()) { setExtras([...screenExtras(state), extra.trim()]); setExtra(''); } }}>
          <input className="grow" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Add a tidy-up…" aria-label="New tidy-up" />
          <button className="btn" type="submit">Add</button>
        </form>
        <div className="family-goal-edit">
          <span className="muted">Or buy it:</span>
          <NumberField className="reward-cost" value={tvPrice(state).stars} min={1} onCommit={(n) => setTv({ stars: n })} aria-label="Stars for screen time" />
          <span className="muted">⭐ =</span>
          <NumberField className="reward-cost" value={tvPrice(state).minutes} min={5} onCommit={(n) => setTv({ minutes: n })} aria-label="Minutes of screen time" />
          <span className="muted">minutes</span>
        </div>
        <div className="family-goal-edit">
          <span className="muted">Last start:</span>
          <input type="time" value={tvPrice(state).lastStart} onChange={(e) => setTv({ lastStart: e.target.value })} aria-label="Screen time has to start before" />
          <span className="muted">Screens off:</span>
          <input type="time" value={tvPrice(state).screensOff} onChange={(e) => setTv({ screensOff: e.target.value })} aria-label="Screens off at" />
        </div>
        <p className="hint">After the last start time, kids can't earn or buy screen time, and stars only buy time that ends before screens go off.</p>
      </div>

      <div className="chart-start">
        <h3>Chart started</h3>
        <p className="hint">Stars, streaks, great days and the family goal only count from this day. Change it to start fresh; nothing is deleted.</p>
        <input type="date" value={choreStart(state)} onChange={(e) => update('choreSettings', () => [{ ...((state.choreSettings || [])[0] || {}), startDate: e.target.value }])}
          aria-label="Chart start date" />
      </div>

      {history.length > 0 && (
        <details className="star-history">
          <summary>Recent rewards &amp; bonuses</summary>
          <ul>
            {history.map((l) => (
              <li key={l.id}>
                <span>{kidName(l.kidId)}: {l.label}</span>
                <span className="muted">{l.type === 'redeem' ? `−${l.amount}` : `+${l.amount}`} ⭐ · {new Date(l.at).toLocaleDateString()}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

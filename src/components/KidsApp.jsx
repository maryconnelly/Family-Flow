import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store.js';
import { todayKey } from '../dates.js';
import { checkedSet, choresDue, kidStyle, screenStatus, starBalance } from '../kids.js';
import KidMode from './KidMode.jsx';

// The kids-only chore chart for the family tablet (open /kids): pick who's doing chores, then kid mode.
// Leaving kid mode comes back here, so there's no way into the calendar, budget or other grown-up tabs.
export default function KidsApp() {
  // Keeps a copy on the tablet, so the chart opens and checkmarks still count while the computer is asleep.
  const { state, update, error, offline } = useStore({ scope: 'kids', cache: 'homehub-kids' });
  const [kidId, setKidId] = useState(null);
  const kidRef = useRef(null);
  kidRef.current = kidId;
  const updateWaiting = useRef(false);

  useEffect(() => {
    document.title = 'Chore Chart';
    document.body.classList.add('kids-app');
  }, []);

  // When a new version of the chart has been downloaded, switch to it on the "Who's doing chores?" screen
  // (never in the middle of someone's chores). The tablet stays open for days, so look for one now and then.
  useEffect(() => {
    const ac = window.applicationCache;
    if (!ac) return undefined;
    const onReady = () => {
      updateWaiting.current = true;
      if (!kidRef.current) window.location.reload();
    };
    ac.addEventListener('updateready', onReady);
    if (ac.status === ac.UPDATEREADY) onReady();
    const timer = setInterval(() => { try { if (!document.hidden) ac.update(); } catch { /* not cached yet */ } }, 10 * 60 * 1000);
    return () => { ac.removeEventListener('updateready', onReady); clearInterval(timer); };
  }, []);
  useEffect(() => { if (!kidId && updateWaiting.current) window.location.reload(); }, [kidId]);

  const offlineNote = offline && <div className="kids-offline">📴 The computer is asleep. Checkmarks are saved on this tablet and will catch up later.</div>;

  if (error && !state) return <div className="kids-home"><p className="kids-home-msg">Can't reach Home Hub. Is the computer awake? (This only happens the very first time; after that the chart works without it.)</p></div>;
  if (!state) return <div className="kids-home"><p className="kids-home-msg">Loading…</p></div>;

  const kid = state.kids.find((k) => k.id === kidId);
  if (kid) return <>{offlineNote}<KidMode state={state} update={update} kid={kid} onExit={() => setKidId(null)} onSwitch={setKidId} /></>;

  const today = todayKey();
  const checked = checkedSet(state);
  return (
    <div className="kids-home">
      {offlineNote}
      <h1>Who's doing chores?</h1>
      <div className="kids-home-kids">
        {state.kids.map((k, i) => {
          const due = choresDue(state.chores, k.id, today);
          const left = due.filter((c) => !checked.has(`${c.id}|${today}`)).length;
          const free = screenStatus(state, k.id, today, checked).free;
          return (
            <button key={k.id} type="button" className={`kids-home-kid ${i % 2 ? 'kid-b' : 'kid-a'}`} onClick={() => setKidId(k.id)}>
              <span className="kids-home-avatar">{k.avatar || '🙂'}</span>
              <span className="kids-home-name">{k.name}</span>
              <span className="kids-home-sub">
                {kidStyle(k) === 'stars' && <>⭐ {starBalance(state, k.id).available} · </>}
                {due.length === 0 ? 'Nothing today' : left === 0 ? 'All done! 🎉' : `${left} to do`}
                {free && ' · 📺 free'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

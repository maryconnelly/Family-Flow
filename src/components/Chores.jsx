import { useRef, useState } from 'react';
import { addDays, fmtMonthDay, todayKey, toKey } from '../dates.js';
import { newId } from '../store.js';
import { AVATARS, GREAT_DAY_OPTIONS, SECTIONS, deadlineToday, fmtDeadline, currentSection, doneDays, earnsBySection, gameLevel, kidStyle, sectionOf, setChoreDone, starBalance, streakInfo, unlocked } from '../kids.js';
import { FamilyTablet } from './Gate.jsx';
import KidMode from './KidMode.jsx';
import KidRewards from './KidRewards.jsx';
import { PicturePicker } from './ChorePicture.jsx';

// Days are stored as getDay() numbers: 0 = Sunday … 6 = Saturday.
const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const PRESETS = [
  ['Every day', EVERY_DAY],
  ['Weekdays', [1, 2, 3, 4, 5]],
  ['Weekends', [0, 6]],
];


function SectionPicker({ value, onChange }) {
  return (
    <div className="segmented" role="group" aria-label="Time of day">
      {SECTIONS.map(([id, label]) => (
        <button key={id} type="button" className={value === id ? 'active' : ''} aria-pressed={value === id} onClick={() => onChange(id)}>
          {label}
        </button>
      ))}
    </div>
  );
}

const sameDays = (a, b) => a.length === b.length && a.every((d) => b.includes(d));

function describeDays(days) {
  const preset = PRESETS.find(([, d]) => sameDays(d, days));
  if (preset) return preset[0];
  if (days.length === 0) return 'No days';
  return [...days].sort().map((d) => DAY_NAMES[d]).join(', ');
}

function DayPicker({ days, onChange }) {
  const toggle = (d) => onChange(days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort());
  return (
    <div className="day-picker">
      <div className="day-toggles" role="group" aria-label="Repeat on">
        {LETTERS.map((letter, d) => (
          <button
            key={d}
            type="button"
            className={days.includes(d) ? 'on' : ''}
            aria-pressed={days.includes(d)}
            aria-label={DAY_NAMES[d]}
            onClick={() => toggle(d)}
          >
            {letter}
          </button>
        ))}
      </div>
      {PRESETS.map(([label, preset]) => (
        <button key={label} type="button" className="link-btn" onClick={() => onChange(preset)}>
          {label}
        </button>
      ))}
    </div>
  );
}

// A chore broken into small steps; kid mode shows one step at a time.
function StepsEditor({ steps, onChange }) {
  const list = steps.length ? steps : [];
  const set = (i, v) => onChange(list.map((s, j) => (j === i ? v : s)));
  return (
    <div className="steps-edit">
      <span className="hint">Steps (kid mode shows one at a time):</span>
      <ol>
        {list.map((s, i) => (
          <li key={i}>
            <input className="plain" value={s} onChange={(e) => set(i, e.target.value)} placeholder={`Step ${i + 1}`} aria-label={`Step ${i + 1}`}
              autoFocus={!s && i === list.length - 1} />
            <button type="button" className="icon-btn subtle" aria-label={`Remove step ${i + 1}`} onClick={() => onChange(list.filter((_, j) => j !== i))}>×</button>
          </li>
        ))}
      </ol>
      <button type="button" className="link-btn" onClick={() => onChange([...list, ''])}>+ Add a step</button>
    </div>
  );
}

function ChoreExtras({ chore, patch, style }) {
  return (
    <div className="chore-extras">
      {style === 'stars' && (
        <label>
          <span className="hint">Stars</span>
          <select value={chore.stars || 1} onChange={(e) => patch({ stars: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{'⭐'.repeat(n)}</option>)}
          </select>
        </label>
      )}
      <label>
        <span className="hint">Done by</span>
        <span className="deadline-input">
          <input type="time" value={chore.deadline || ''} onChange={(e) => patch({ deadline: e.target.value || undefined })} aria-label="Done by time" />
          {chore.deadline && <button type="button" className="icon-btn subtle" onClick={() => patch({ deadline: undefined })} aria-label="Remove deadline" title="Remove">×</button>}
        </span>
      </label>
      <label>
        <span className="hint">Timer</span>
        <select value={chore.minutes || 0} onChange={(e) => patch({ minutes: Number(e.target.value) || undefined })}>
          <option value={0}>None</option>
          {[1, 2, 3, 5, 10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} min</option>)}
        </select>
      </label>
      <StepsEditor steps={chore.steps || []} onChange={(steps) => patch({ steps: steps.length ? steps : undefined })} />
    </div>
  );
}

const choreMeta = (chore, style) => [
  style === 'stars' && (chore.stars || 1) > 1 && `${'⭐'.repeat(chore.stars)}`,
  chore.deadline && `⏰ by ${fmtDeadline(chore.deadline)}`,
  chore.minutes && `⏱ ${chore.minutes}m`,
  chore.steps?.filter((x) => x.trim()).length && ((n) => `${n} step${n === 1 ? '' : 's'}`)(chore.steps.filter((x) => x.trim()).length),
].filter(Boolean).join(' · ');

// Moves chore `id` just before (or after) `targetId` in the full chores array; display order follows array order.
function moveChore(chores, id, targetId, after) {
  if (id === targetId) return chores;
  const moving = chores.find((c) => c.id === id);
  const rest = chores.filter((c) => c.id !== id);
  const i = rest.findIndex((c) => c.id === targetId);
  if (!moving || i < 0) return chores;
  rest.splice(after ? i + 1 : i, 0, moving);
  return rest;
}

// One window for adding or changing a chore, with every option, and checkboxes for kids and times of day:
// each extra kid or time of day checked adds a copy of the chore there.
function ChoreDialog({ kids, initialKids, initialSection, editing, onAdd, onSave, onDelete, onClose }) {
  const blank = { name: '', days: EVERY_DAY, sections: [initialSection], stars: 1 };
  const [draft, setDraft] = useState(() => (editing
    ? { name: editing.name, image: editing.image, days: editing.days, sections: [sectionOf(editing)], stars: editing.stars || 1,
      deadline: editing.deadline, minutes: editing.minutes, steps: editing.steps }
    : blank));
  const [kidIds, setKidIds] = useState(editing ? [editing.kidId] : initialKids);
  const [added, setAdded] = useState('');
  const nameRef = useRef(null);
  const patch = (p) => setDraft((d) => ({ ...d, ...p }));
  const toggleKid = (id) => setKidIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const chosen = kids.filter((k) => kidIds.includes(k.id));
  const anyStars = chosen.some((k) => kidStyle(k) === 'stars' && !earnsBySection(k));
  const ready = draft.name.trim() && kidIds.length > 0 && draft.days.length > 0 && draft.sections.length > 0;
  const toggleSection = (id) => patch({ sections: draft.sections.includes(id) ? draft.sections.filter((x) => x !== id) : SECTIONS.map(([x]) => x).filter((x) => x === id || draft.sections.includes(x)) });

  function submit(e, again) {
    e.preventDefault();
    if (!ready) return;
    if (editing) {
      onSave(editing, kidIds, draft);
      return onClose();
    }
    onAdd(kidIds, draft);
    if (again) {
      setAdded(`Added "${draft.name.trim()}" for ${chosen.map((k) => k.name).join(' and ')}.`);
      setDraft({ ...blank, days: draft.days, sections: draft.sections });
      nameRef.current?.focus();
      nameRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    } else onClose();
  }

  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <form className="dialog chore-dialog" onSubmit={(e) => submit(e, false)} role="dialog" aria-modal="true" aria-label={editing ? 'Change chore' : 'New chore'}>
        <input ref={nameRef} className="event-title-input" autoFocus value={draft.name} onChange={(e) => patch({ name: e.target.value })}
          placeholder="Chore name, e.g. 🪥 Brush teeth" aria-label="Chore name" />
        <PicturePicker name={draft.name} image={draft.image} onChange={patch} />
        <fieldset className="chore-kids">
          <legend>For</legend>
          {kids.map((k) => (
            <label key={k.id} className={`kid-check ${kidIds.includes(k.id) ? 'on' : ''} ${k.id === 'kid2' ? 'kid-b' : 'kid-a'}`}>
              <input type="checkbox" checked={kidIds.includes(k.id)} onChange={() => toggleKid(k.id)} />
              <span className="kid-check-avatar">{k.avatar || '🙂'}</span>{k.name}
            </label>
          ))}
        </fieldset>
        <div className="chore-dialog-row">
          <span className="hint">Time of day (check more than one to add it to each)</span>
          <div className="section-checks" role="group" aria-label="Time of day">
            {SECTIONS.map(([id, label]) => (
              <label key={id} className={`section-check ${draft.sections.includes(id) ? 'on' : ''}`}>
                <input type="checkbox" checked={draft.sections.includes(id)} onChange={() => toggleSection(id)} />{label}
              </label>
            ))}
          </div>
        </div>
        <div className="chore-dialog-row">
          <span className="hint">Repeats on</span>
          <DayPicker days={draft.days} onChange={(days) => patch({ days })} />
        </div>
        <ChoreExtras chore={draft} style={anyStars ? 'stars' : 'stickers'} patch={patch} />
        {added && <p className="hint chore-added">✓ {added}</p>}
        {editing && kidIds.length * draft.sections.length > 1 && (
          <p className="hint">This chore stays as is, and a copy is added for each other kid and time of day you've checked.</p>
        )}
        <div className="chore-dialog-actions">
          {!ready && <span className="chore-dialog-need">{!draft.name.trim() ? 'Type a chore name' : !kidIds.length ? 'Check which kid it’s for' : !draft.sections.length ? 'Pick a time of day' : 'Pick at least one day'}</span>}
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          {editing && <button type="button" className="btn danger-btn" onClick={() => { onDelete(editing); onClose(); }}>Delete</button>}
          <span className="grow" />
          {editing ? (
            <button type="submit" className="btn primary" disabled={!ready}>Save</button>
          ) : (
            <>
              <button type="button" className="btn" disabled={!ready} onClick={(e) => submit(e, true)}>Add &amp; make another</button>
              <button type="submit" className="btn primary" disabled={!ready}>Add chore</button>
            </>
          )}
        </div>
      </form>
    </div>
  );
}

function DayNav({ date, setDate }) {
  const isToday = toKey(date) === todayKey();
  const now = new Date();
  return (
    <div className="week-nav">
      {/* Placed first so the arrows don't shift when it appears. */}
      {!isToday && (
        <button className="link-btn" onClick={() => setDate(new Date(now.getFullYear(), now.getMonth(), now.getDate()))}>
          Today
        </button>
      )}
      <button className="icon-btn" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day">‹</button>
      <span className="week-label day-label">
        {isToday ? 'Today' : date.toLocaleDateString(undefined, { weekday: 'long' })}
        <span className="muted"> · {fmtMonthDay(date)}</span>
      </span>
      <button className="icon-btn" onClick={() => setDate(addDays(date, 1))} aria-label="Next day">›</button>
    </div>
  );
}

function KidSettings({ kid, state, update }) {
  const patch = (p) => update('kids', (ks) => ks.map((k) => (k.id === kid.id ? { ...k, ...p } : k)));
  const days = doneDays(state, kid.id);
  return (
    <div className="kid-settings">
      <label>
        <span className="hint">Kid mode style</span>
        <select value={kidStyle(kid)} onChange={(e) => patch({ style: e.target.value })}>
          <option value="stars">Stars, steps &amp; reward shop</option>
          <option value="stickers">Picture tiles &amp; stickers (little kids)</option>
        </select>
      </label>
      {kidStyle(kid) === 'stars' && (
        <label>
          <span className="hint">Earn stars</span>
          <select value={earnsBySection(kid) ? 'section' : 'chore'} onChange={(e) => patch({ earnBy: e.target.value === 'section' ? 'section' : undefined })}>
            <option value="chore">For each chore (set per chore)</option>
            <option value="section">1 star for each part of the day, when every chore in it is done</option>
          </select>
        </label>
      )}
      <label>
        <span className="hint">Reward game level</span>
        <select value={gameLevel(kid)} onChange={(e) => patch({ gameLevel: e.target.value })}>
          <option value="little">Little kid: gentle, slow, nothing to avoid</option>
          <option value="big">Big kid: faster, with a twist (colors, things to dodge, longer patterns)</option>
        </select>
      </label>
      <label>
        <span className="hint">A great day (counts toward streaks, unlocks and the sticker chart) is</span>
        <select value={kid.greatDay ?? 75} onChange={(e) => patch({ greatDay: Number(e.target.value) })}>
          {GREAT_DAY_OPTIONS.map(([pct, label]) => <option key={pct} value={pct}>{label}</option>)}
        </select>
      </label>
      <div>
        <span className="hint">Buddy</span>
        <div className="avatar-row">
          {AVATARS.map(([emoji, at]) => (
            <button key={emoji} type="button" className={kid.avatar === emoji ? 'on' : ''} disabled={!unlocked(kid, days, at)}
              onClick={() => patch({ avatar: emoji })} title={unlocked(kid, days, at) ? undefined : `Unlocks after ${at} great days`}>{emoji}</button>
          ))}
        </div>
      </div>
      <label className="check-row">
        <input type="checkbox" checked={Boolean(kid.unlockAll)} onChange={(e) => patch({ unlockAll: e.target.checked })} />
        Unlock every buddy and world now <span className="muted">({days} great days so far)</span>
      </label>
    </div>
  );
}

function KidChart({ kid, chores, section, sectionLabel, date, today, checked, state, update, onKidMode, onEditChore }) {
  const [settings, setSettings] = useState(false);
  const style = kidStyle(kid);
  const metaStyle = earnsBySection(kid) ? 'section' : style;
  const stars = starBalance(state, kid.id);
  const { streak } = streakInfo(state, kid.id, checked);
  const [draggingId, setDraggingId] = useState(null);
  const [dropTarget, setDropTarget] = useState(null); // { id, after }

  const dateKey = toKey(date);
  const weekday = date.toLocaleDateString(undefined, { weekday: 'long' });
  const isFuture = dateKey > today;
  const due = chores.filter((c) => c.days.includes(date.getDay()));
  const notDue = chores.filter((c) => !c.days.includes(date.getDay()));
  const doneCount = due.filter((c) => checked.has(`${c.id}|${dateKey}`)).length;

  const patchChore = (id, p) => update('chores', (cs) => cs.map((c) => (c.id === id ? { ...c, ...p } : c)));
  const removeChore = (chore) => {
    update('chores', (cs) => cs.filter((c) => c.id !== chore.id));
    update('choreChecks', (cs) => cs.filter((c) => c.choreId !== chore.id));
  };
  const toggle = (chore) => setChoreDone(state, update, chore, dateKey, !checked.has(`${chore.id}|${dateKey}`));
  const reorder = (id, targetId, after) => update('chores', (cs) => moveChore(cs, id, targetId, after));

  // Arrow keys on a focused handle move the chore past its neighbor in the same list.
  function onHandleKey(e, list, index) {
    const neighbor = e.key === 'ArrowUp' ? list[index - 1] : e.key === 'ArrowDown' ? list[index + 1] : null;
    if (!neighbor) return;
    e.preventDefault();
    const id = list[index].id;
    reorder(id, neighbor.id, e.key === 'ArrowDown');
    requestAnimationFrame(() => document.querySelector(`[data-handle="${id}"]`)?.focus());
  }

  // Dropping above a row's middle inserts before it, below inserts after.
  const dragProps = (chore) => ({
    onDragOver: (e) => {
      if (!draggingId) return; // Ignore drags from the other kid's chart.
      e.preventDefault();
      const rect = e.currentTarget.getBoundingClientRect();
      const after = e.clientY > rect.top + rect.height / 2;
      if (dropTarget?.id !== chore.id || dropTarget.after !== after) setDropTarget({ id: chore.id, after });
    },
    onDrop: (e) => {
      if (!draggingId) return;
      e.preventDefault();
      if (dropTarget) reorder(draggingId, dropTarget.id, dropTarget.after);
      setDraggingId(null);
      setDropTarget(null);
    },
  });

  function renderChore(chore, list, index, checkable) {
    const done = checkable && checked.has(`${chore.id}|${dateKey}`);
    const classes = [
      'chore-item',
      done && 'done',
      draggingId === chore.id && 'dragging',
      dropTarget?.id === chore.id && draggingId !== chore.id && (dropTarget.after ? 'drop-after' : 'drop-before'),
    ].filter(Boolean).join(' ');
    return (
      <li key={chore.id} className={classes} {...dragProps(chore)}>
        <button
          type="button"
          className="drag-handle"
          draggable
          data-handle={chore.id}
          aria-label={`Reorder ${chore.name} (use arrow keys)`}
          title="Drag to reorder"
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', chore.id);
            e.dataTransfer.setDragImage(e.currentTarget.closest('li'), 12, 16);
            setDraggingId(chore.id);
          }}
          onDragEnd={() => {
            setDraggingId(null);
            setDropTarget(null);
          }}
          onKeyDown={(e) => onHandleKey(e, list, index)}
        >
          ⠿
        </button>
        {checkable && (
          <input
            type="checkbox"
            className="chore-check"
            checked={done}
            disabled={isFuture}
            title={isFuture ? 'Not yet!' : undefined}
            aria-label={`${chore.name} done`}
            onChange={() => toggle(chore)}
          />
        )}
        {chore.image && <img className="chore-thumb" src={chore.image} alt="" />}
        <div className="chore-text">
          <input
            className="plain chore-name"
            value={chore.name}
            aria-label="Chore name"
            title="Click to rename"
            onChange={(e) => patchChore(chore.id, { name: e.target.value })}
          />
          <button className={`link-btn chore-days ${checkable && !done && dateKey === today && chore.deadline && new Date() > deadlineToday(chore.deadline) ? 'late' : ''}`} onClick={() => onEditChore(chore)} title="Change this chore">
            {describeDays(chore.days)}{choreMeta(chore, metaStyle) && ` · ${choreMeta(chore, metaStyle)}`} ▾
          </button>
        </div>
        <button className="icon-btn subtle" onClick={() => removeChore(chore)} aria-label={`Delete ${chore.name}`} title="Delete chore">×</button>
      </li>
    );
  }

  return (
    <div className={`panel kid-panel ${kid.id === 'kid2' ? 'kid-b' : 'kid-a'}`}>
      <div className="panel-head">
        <span className="kid-avatar" aria-hidden="true">{kid.avatar || '🙂'}</span>
        <input
          className="plain title-input"
          value={kid.name}
          aria-label="Kid's name"
          title="Click to rename"
          onChange={(e) => update('kids', (ks) => ks.map((k) => (k.id === kid.id ? { ...k, name: e.target.value } : k)))}
        />
        <div className="kid-stats">
          {due.length > 0 && (doneCount === due.length ? (
            <span className="all-done">✓ All done!</span>
          ) : (
            <span><strong>{doneCount}/{due.length}</strong> done</span>
          ))}
          {style === 'stars' && <span title="Stars to spend">⭐ {stars.available}</span>}
          {streak > 0 && <span title="Great days in a row">🔥 {streak}</span>}
          <button className="icon-btn subtle kid-gear" onClick={() => setSettings(!settings)} aria-expanded={settings} aria-label={`${kid.name} settings`} title="Settings">⚙️</button>
          <button className="btn kid-mode-btn" onClick={onKidMode}>▶ Kid mode</button>
        </div>
      </div>
      {settings && <KidSettings kid={kid} state={state} update={update} />}

      {chores.length === 0 ? (
        <p className="empty">No {sectionLabel.toLowerCase()} chores yet.</p>
      ) : due.length === 0 ? (
        <p className="empty">No {sectionLabel.toLowerCase()} chores on {weekday}. 🎉</p>
      ) : (
        <ul className="chore-list">{due.map((chore, i) => renderChore(chore, due, i, true))}</ul>
      )}

      {notDue.length > 0 && (
        <details className="not-due">
          <summary>{notDue.length} not on {weekday}</summary>
          <ul className="chore-list">{notDue.map((chore, i) => renderChore(chore, notDue, i, false))}</ul>
        </details>
      )}

    </div>
  );
}


export default function Chores({ state, update }) {
  const { kids, chores, choreChecks } = state;
  const [section, setSection] = useState(currentSection);
  const [kidModeId, setKidModeId] = useState(null);
  const [newChoreFor, setNewChoreFor] = useState(null); // kid ids to start checked; null = closed
  const [editingChore, setEditingChore] = useState(null);

  const choreFields = (d) => {
    const steps = d.steps?.filter((x) => x.trim());
    return { name: d.name.trim(), image: d.image, days: d.days, stars: d.stars > 1 ? d.stars : undefined,
      deadline: d.deadline || undefined, minutes: d.minutes || undefined, steps: steps?.length ? steps : undefined };
  };

  // Saving an existing chore: it keeps its place (and history) for the first kid/time checked, preferring where it is now;
  // every other checked kid and time of day gets a new copy.
  function saveChore(original, kidIds, d) {
    const fields = choreFields(d);
    const combos = kidIds.flatMap((kidId) => d.sections.map((section) => ({ kidId, section })));
    const keepIndex = Math.max(0, combos.findIndex((c) => c.kidId === original.kidId && c.section === sectionOf(original)));
    const keep = combos[keepIndex];
    const copies = combos.filter((_, i) => i !== keepIndex);
    const now = Date.now();
    update('chores', (cs) => [
      ...cs.map((c) => (c.id === original.id ? { ...c, ...fields, ...keep } : c)),
      ...copies.map((m, i) => ({ id: newId(), ...m, ...fields, createdAt: now + i })),
    ]);
  }
  function deleteChore(chore) {
    update('chores', (cs) => cs.filter((c) => c.id !== chore.id));
    update('choreChecks', (cs) => cs.filter((c) => c.choreId !== chore.id));
  }

  function addChore(kidIds, d) {
    const steps = d.steps?.filter((x) => x.trim());
    const base = { name: d.name.trim(), image: d.image, days: d.days, stars: d.stars > 1 ? d.stars : undefined,
      deadline: d.deadline || undefined, minutes: d.minutes || undefined, steps: steps?.length ? steps : undefined };
    const now = Date.now();
    const made = kidIds.flatMap((kidId) => d.sections.map((section) => ({ kidId, section })));
    update('chores', (cs) => [...cs, ...made.map((m, i) => ({ id: newId(), ...m, ...base, createdAt: now + i }))]);
  }
  const kidModeKid = kids.find((k) => k.id === kidModeId);
  const [date, setDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  });
  const today = todayKey();
  const checked = new Set(choreChecks.map((c) => `${c.choreId}|${c.date}`));
  const sectionLabel = SECTIONS.find(([id]) => id === section)[1].replace(/^\S+\s/, '');

  return (
    <section>
      <div className="toolbar">
        <div className="section-tabs">
          <SectionPicker value={section} onChange={setSection} />
        </div>
        <div className="toolbar-left">
          <button type="button" className="btn primary" onClick={() => setNewChoreFor([])}>+ New chore</button>
          <DayNav date={date} setDate={setDate} />
        </div>
      </div>
      <div className="kid-grid">
        {kids.map((kid) => (
          <KidChart
            key={kid.id}
            kid={kid}
            chores={chores.filter((c) => c.kidId === kid.id && sectionOf(c) === section)}
            section={section}
            sectionLabel={sectionLabel}
            date={date}
            today={today}
            checked={checked}
            state={state}
            update={update}
            onKidMode={() => setKidModeId(kid.id)}
            onEditChore={setEditingChore}
          />
        ))}
      </div>
      <KidRewards state={state} update={update} />
      <FamilyTablet />
      {newChoreFor && (
        <ChoreDialog kids={kids} initialKids={newChoreFor} initialSection={section} onAdd={addChore} onClose={() => setNewChoreFor(null)} />
      )}
      {editingChore && (
        <ChoreDialog key={editingChore.id} kids={kids} editing={editingChore} onSave={saveChore} onDelete={deleteChore} onClose={() => setEditingChore(null)} />
      )}
      {kidModeKid && <KidMode state={state} update={update} kid={kidModeKid} onExit={() => setKidModeId(null)} onSwitch={setKidModeId} />}
    </section>
  );
}

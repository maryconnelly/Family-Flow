import { useLayoutEffect, useRef } from 'react';

// Advent plans: one activity for each day from December 1 to 24, planned right on the calendar.
export const ADVENT_DAYS = 24;

// The advent day a calendar date falls on ({ year, day }), or null outside December 1–24.
export function adventDay(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return m === 12 && d <= ADVENT_DAYS ? { year: y, day: d } : null;
}
const findEntry = (state, year, day) => (state.advent || []).find((a) => a.year === year && a.day === day);
export const adventEntry = (state, dateKey) => {
  const a = adventDay(dateKey);
  return a ? findEntry(state, a.year, a.day) || null : null;
};
function patchAdvent(update, year, day, p) {
  const id = `${year}-${day}`;
  update('advent', (as) => {
    const list = as || [];
    return list.some((a) => a.id === id) ? list.map((a) => (a.id === id ? { ...a, ...p } : a)) : [...list, { id, year, day, emoji: '', activity: '', ...p }];
  });
}

// A text box that wraps and grows to fit what's typed (Enter just finishes, since a plan is one line of text).
function GrowingText({ value, onChange, placeholder, label }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea ref={ref} className="plain advent-text" rows={1} value={value} placeholder={placeholder} aria-label={label}
      onChange={(e) => onChange(e.target.value.replace(/\n/g, ' '))} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur())} />
  );
}

// The advent plan on a Week view day: type to plan it, check it off once you've done it.
export function AdventSlot({ state, update, dateKey }) {
  const a = adventDay(dateKey);
  if (!a) return null;
  const e = findEntry(state, a.year, a.day) || {};
  const label = [e.emoji, e.activity].filter(Boolean).join(' ');
  const set = (text) => {
    // A leading emoji typed in the box becomes the day's emoji.
    const m = text.match(/^(\p{Extended_Pictographic}[\u200d\ufe0f\p{Extended_Pictographic}]*)\s*(.*)$/u);
    patchAdvent(update, a.year, a.day, m ? { emoji: m[1], activity: m[2] } : { emoji: '', activity: text });
  };
  return (
    <div className={`advent-slot ${e.done ? 'done' : ''}`}>
      <span className="advent-slot-tag" title={`Advent · December ${a.day}`}>🎄 {a.day}</span>
      <GrowingText value={label} onChange={set} placeholder="Advent activity…" label={`Advent activity for December ${a.day}`} />
      {e.activity && (
        <input type="checkbox" checked={Boolean(e.done)} onChange={(ev) => patchAdvent(update, a.year, a.day, { done: ev.target.checked })} aria-label="Done" title="Done" />
      )}
    </div>
  );
}

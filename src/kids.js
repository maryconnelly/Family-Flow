// Motivation features for the Kids tab: stars, rewards, streaks, unlockable avatars/themes, and the family goal.
import { addDays, fromKey, startOfWeek, todayKey, toKey } from './dates.js';
import { newId } from './store.js';

export const SECTIONS = [
  ['morning', '☀️ Morning'],
  ['afterschool', '🎒 After School'],
  ['evening', '🌙 Evening'],
];
// Chores saved before sections existed count as Morning.
export const sectionOf = (chore) => (SECTIONS.some(([id]) => id === chore.section) ? chore.section : 'morning');

// Opens on the part of the day it is now.
export function currentSection() {
  const hour = new Date().getHours();
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afterschool';
  return 'evening';
}

// 'stars' = steps, timers, stars and the reward shop. 'stickers' = big picture tiles and a sticker each, no points.
export const kidStyle = (kid) => (kid.style === 'stickers' ? 'stickers' : 'stars');
export const starsFor = (chore) => Math.max(1, Number(chore.stars) || 1);
// Kids set to earn by part of the day get 1 star for finishing every chore in Morning, After School or Evening (not per chore).
export const earnsBySection = (kid) => kid?.earnBy === 'section';
// Reward games: 'little' (gentle) or 'big' (faster, with a twist). Defaults to big for star-style kids, little for picture tiles.
export const gameLevel = (kid) => kid?.gameLevel || (kidStyle(kid) === 'stars' ? 'big' : 'little');
const sectionStarId = (kidId, dateKey, section) => `section|${kidId}|${dateKey}|${section}`;

// The emoji at the start of a chore's name is its picture ("🐶 🦴Feed the dog" → "🐶 🦴", "Feed the dog").
export function splitPicture(name) {
  const m = name.match(/^([\p{Extended_Pictographic}\p{Emoji_Component}‍️\s]+)(.*)$/u);
  if (!m || !/\p{Extended_Pictographic}/u.test(m[1])) return { picture: '', label: name.trim() };
  return { picture: m[1].trim(), label: m[2].trim() || m[1].trim() };
}

/* ---------- Start date ---------- */

// The day the kids' chart officially started. Earlier check marks stay in the history but don't count toward
// stars, streaks, great days, unlocks, the sticker chart or the family goal.
export const choreStart = (state) => (state.choreSettings || [])[0]?.startDate || '';
const ledgerDate = (l) => l.date || toKey(new Date(l.at));

/* ---------- Deadlines ---------- */

// A chore's optional "done by" time ("07:30") as a Date today, and how it reads ("7:30 AM").
export function deadlineToday(time, now = new Date()) {
  if (!time) return null;
  const [h, m] = time.split(':').map(Number);
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
}
export const fmtDeadline = (time) => deadlineToday(time)?.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) ?? '';

/* ---------- Checking off ---------- */

// A chore counts on a day if it's scheduled then and existed by the end of that day.
export function choresDue(chores, kidId, dateKey, section) {
  const day = fromKey(dateKey);
  const endOfDay = addDays(day, 1).getTime();
  return chores.filter((c) => c.kidId === kidId && c.days.includes(day.getDay()) && (!c.createdAt || c.createdAt < endOfDay)
    && (!section || sectionOf(c) === section));
}

export const checkKey = (choreId, date) => `${choreId}|${date}`;
export const checkedSet = (state) => new Set(state.choreChecks.map((c) => checkKey(c.choreId, c.date)));

// Checking a chore earns its stars right away; unchecking the same chore (a mis-tap) takes those stars back off.
// Stars already earned stay even if the chore is later deleted.
export function setChoreDone(state, update, chore, dateKey, done) {
  const isDone = state.choreChecks.some((c) => c.choreId === chore.id && c.date === dateKey);
  if (isDone === done) return;
  if (earnsBySection(state.kids.find((k) => k.id === chore.kidId))) {
    const section = sectionOf(chore);
    const sid = sectionStarId(chore.kidId, dateKey, section);
    if (done) {
      update('choreChecks', (cs) => [...cs, { choreId: chore.id, date: dateKey }]);
      const checked = checkedSet(state).add(checkKey(chore.id, dateKey));
      const allDone = choresDue(state.chores, chore.kidId, dateKey, section).every((c) => checked.has(checkKey(c.id, dateKey)));
      const label = `All ${SECTIONS.find(([id]) => id === section)?.[1] ?? section} chores`;
      if (allDone) update('starLedger', (ls) => ((ls || []).some((l) => l.id === sid) ? ls : [...(ls || []), { id: sid, kidId: chore.kidId, type: 'earn', amount: 1, section, date: dateKey, label, at: Date.now() }]));
    } else {
      update('choreChecks', (cs) => cs.filter((c) => !(c.choreId === chore.id && c.date === dateKey)));
      update('starLedger', (ls) => (ls || []).filter((l) => l.id !== sid));
      update('stepChecks', (ss) => (ss || []).filter((s) => !(s.choreId === chore.id && s.date === dateKey)));
    }
    return;
  }
  if (done) {
    update('choreChecks', (cs) => [...cs, { choreId: chore.id, date: dateKey }]);
    update('starLedger', (ls) => [...(ls || []), { id: newId(), kidId: chore.kidId, type: 'earn', amount: starsFor(chore), choreId: chore.id, date: dateKey, label: chore.name, at: Date.now() }]);
  } else {
    update('choreChecks', (cs) => cs.filter((c) => !(c.choreId === chore.id && c.date === dateKey)));
    update('starLedger', (ls) => (ls || []).filter((l) => !(l.type === 'earn' && l.choreId === chore.id && l.date === dateKey)));
    update('stepChecks', (ss) => (ss || []).filter((s) => !(s.choreId === chore.id && s.date === dateKey)));
  }
}

export function stepsDone(state, choreId, dateKey) {
  return new Set((state.stepChecks || []).filter((s) => s.choreId === choreId && s.date === dateKey).map((s) => s.step));
}

/* ---------- Stars ---------- */

// balance = earned − rewards approved; available also holds back rewards waiting for a grown-up.
export function starBalance(state, kidId) {
  let balance = 0;
  let pending = 0;
  const start = choreStart(state);
  for (const l of state.starLedger || []) {
    if (l.kidId !== kidId || ledgerDate(l) < start) continue;
    if (l.type === 'earn' || l.type === 'bonus') balance += l.amount;
    else if (l.type === 'redeem' && l.status === 'approved') balance -= l.amount;
    else if (l.type === 'redeem' && l.status === 'pending') pending += l.amount;
  }
  return { balance, pending, available: balance - pending };
}

/* ---------- TV time ---------- */

// What TV costs: `stars` buys `minutes` (set by a grown-up in Stars & rewards). Screen time can only start before
// `lastStart`, and has to be over by `screensOff`.
export const tvPrice = (state) => ({ stars: 1, minutes: 30, lastStart: '19:00', screensOff: '19:30', ...(((state.choreSettings || [])[0] || {}).tv || {}) });

// Whether screen time can still start today, and how many minutes are left before screens go off.
export function screenWindow(state, now = new Date()) {
  const { lastStart, screensOff } = tvPrice(state);
  const closed = Boolean(lastStart) && now >= deadlineToday(lastStart, now);
  const off = screensOff && deadlineToday(screensOff, now);
  const minutesLeft = off ? Math.max(0, Math.floor((off - now) / 60000)) : Infinity;
  return { closed: closed || minutesLeft <= 0, minutesLeft, screensOff };
}
export const fmtMinutes = (m) => (m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m / 60} hour${m === 60 ? '' : 's'}`);

// Screen time rules: every chore from the parts of the day that have started must be done (stars can't skip those).
// Then the tidy-ups (toys out of the living room & kitchen, room clean) make it free; skipping them means paying stars.
export const DEFAULT_SCREEN_EXTRAS = ['🧸 Toys out of the living room & kitchen', '🛏️ Room is clean'];
export const screenExtras = (state) => ((state.choreSettings || [])[0] || {}).screenExtras ?? DEFAULT_SCREEN_EXTRAS;
const sectionIndex = (id) => SECTIONS.findIndex(([x]) => x === id);

export function screenStatus(state, kidId, dateKey, checked = checkedSet(state)) {
  const section = currentSection();
  const upTo = sectionIndex(section);
  const chores = choresDue(state.chores, kidId, dateKey).filter((c) => sectionIndex(sectionOf(c)) <= upTo)
    .map((c) => ({ chore: c, done: checked.has(checkKey(c.id, dateKey)) }));
  // Tidy-ups are checked once per part of the day, since toys come back out.
  const ticks = new Set((state.screenChecks || []).filter((t) => t.kidId === kidId && t.date === dateKey && t.section === section).map((t) => t.item));
  const extras = screenExtras(state).map((item) => ({ item, done: ticks.has(item) }));
  const choresDone = chores.every((x) => x.done);
  const { closed } = screenWindow(state);
  return { section, chores, extras, choresDone, closed, free: !closed && choresDone && extras.every((x) => x.done) };
}

export function setScreenExtra(update, kidId, dateKey, section, item, done) {
  const same = (t) => t.kidId === kidId && t.date === dateKey && t.section === section && t.item === item;
  update('screenChecks', (ts) => (done ? [...(ts || []).filter((t) => !same(t)), { kidId, date: dateKey, section, item }] : (ts || []).filter((t) => !same(t))));
}

// Screen time bought today (approved or waiting for a grown-up).
export function tvToday(state, kidId, dateKey) {
  const mine = (state.starLedger || []).filter((l) => l.kidId === kidId && l.tv && l.date === dateKey && l.type === 'redeem');
  const sum = (st) => mine.filter((l) => l.status === st).reduce((n, l) => n + l.minutes, 0);
  return { approved: sum('approved'), pending: sum('pending') };
}

export function requestTv(state, update, kidId, dateKey, blocks) {
  const { stars, minutes } = tvPrice(state);
  const m = minutes * blocks;
  update('starLedger', (ls) => [...(ls || []), { id: newId(), kidId, type: 'redeem', status: 'pending', tv: true, minutes: m, date: dateKey, amount: stars * blocks, label: `📺 ${fmtMinutes(m)} of screen time`, at: Date.now() }]);
}

// A grown-up can pause a reward for everyone or for one kid: `reward.paused` is { all | <kidId>: until }, where
// until is a "YYYY-MM-DD" key (paused through the end of that day) or 'manual' (until a grown-up turns it back on).
// Returns the pause that applies to this kid now ({ who, until }, until = null for manual), or null.
export function rewardPause(reward, kidId, today = todayKey()) {
  const p = reward.paused || {};
  for (const who of ['all', kidId]) {
    const until = who && p[who];
    if (until === 'manual') return { who, until: null };
    if (until && until >= today) return { who, until };
  }
  return null;
}

// Every pause still in effect today, for the grown-up list ([who, until] pairs).
export const activePauses = (reward, today = todayKey()) =>
  Object.entries(reward.paused || {}).filter(([, u]) => u === 'manual' || u >= today);

// "for today", "until Saturday", "until Dec 12" (the day it comes back), or "until a grown-up turns it back on".
export function fmtPauseUntil(until, today = todayKey()) {
  if (!until || until === 'manual') return 'until a grown-up turns it back on';
  if (until === today) return 'for today';
  const d = addDays(fromKey(until), 1);
  const days = Math.round((d - fromKey(today)) / 86400000);
  return `until ${days < 7 ? d.toLocaleDateString(undefined, { weekday: 'long' }) : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}

export function requestReward(update, kidId, reward) {
  update('starLedger', (ls) => [...(ls || []), { id: newId(), kidId, type: 'redeem', status: 'pending', amount: reward.cost, rewardId: reward.id, label: `${reward.emoji} ${reward.name}`, at: Date.now() }]);
}

/* ---------- Days, streaks and unlocks ---------- */

// How much of a day's chores makes it a "great day" for streaks, unlocks and the sticker chart (per kid; default 75%).
// With lots of chores, requiring every single one would make streaks nearly impossible.
export const GREAT_DAY_OPTIONS = [[100, 'Every chore'], [75, '3 out of 4 chores'], [50, 'Half the chores']];
export const greatDayPct = (state, kidId) => state.kids.find((k) => k.id === kidId)?.greatDay ?? 75;

// For each day: 'done' (a great day), 'missed', or null (nothing was due).
function dayResult(state, checked, kidId, dateKey) {
  if (dateKey < choreStart(state)) return null;
  const due = choresDue(state.chores, kidId, dateKey);
  if (!due.length) return null;
  const done = due.filter((c) => checked.has(checkKey(c.id, dateKey))).length;
  return done * 100 >= due.length * greatDayPct(state, kidId) ? 'done' : 'missed';
}

// Gentle streak: great days in a row. One missed day just pauses it; two missed days in a row
// start it over. Today only counts once it's finished.
export function streakInfo(state, kidId, checked = checkedSet(state)) {
  const today = todayKey();
  const kidChores = state.chores.filter((c) => c.kidId === kidId);
  const firstDay = kidChores.reduce((min, c) => Math.min(min, c.createdAt || Infinity), Infinity);
  const earliestCheck = state.choreChecks.reduce((min, c) => (c.date < min ? c.date : min), today);
  let stop = Number.isFinite(firstDay) ? Math.min(fromKey(earliestCheck).getTime(), firstDay) : fromKey(today).getTime();
  if (choreStart(state)) stop = Math.max(stop, fromKey(choreStart(state)).getTime());

  let streak = 0;
  let paused = null; // whether the most recent day with chores (before today) was missed
  let missedRun = 0;
  let todayDone = false;
  for (let d = fromKey(today), i = 0; d.getTime() >= stop && i < 400; d = addDays(d, -1), i++) {
    const key = toKey(d);
    const r = dayResult(state, checked, kidId, key);
    if (key === today) {
      if (r === 'done') { streak++; todayDone = true; }
      continue;
    }
    if (r === null) continue;
    if (paused === null) paused = r === 'missed';
    if (r === 'done') { streak++; missedRun = 0; continue; }
    if (++missedRun >= 2) break;
  }
  return { streak, paused: paused && streak > 0, todayDone };
}

// Every great day ever. It only goes up, so what it unlocks is never taken away.
export function doneDays(state, kidId, checked = checkedSet(state)) {
  const dates = new Set(state.choreChecks.filter((c) => state.chores.some((ch) => ch.id === c.choreId && ch.kidId === kidId)).map((c) => c.date));
  let n = 0;
  for (const key of dates) if (dayResult(state, checked, kidId, key) === 'done') n++;
  return n;
}

export const AVATARS = [
  ['🐶', 0], ['🐱', 0], ['🦊', 0], ['🐼', 0], ['🐸', 0], ['🦁', 0], ['🐵', 0], ['🐰', 0],
  ['🦄', 3], ['🐙', 5], ['🐲', 7], ['🦖', 10], ['🦈', 14], ['🤖', 21], ['🦸', 30], ['👑', 50],
];

export const THEMES = [
  { id: 'sky', name: 'Sky', emoji: '☁️', at: 0 },
  { id: 'meadow', name: 'Meadow', emoji: '🌼', at: 0 },
  { id: 'ocean', name: 'Ocean', emoji: '🐠', at: 5 },
  { id: 'space', name: 'Space', emoji: '🚀', at: 10 },
  { id: 'jungle', name: 'Jungle', emoji: '🌴', at: 20 },
  { id: 'candy', name: 'Candy', emoji: '🍭', at: 30 },
];

export const unlocked = (kid, days, at) => kid.unlockAll || days >= at;

// What the next all-done day count unlocks, for "3 more days to unlock 🐲".
export function nextUnlock(kid, days) {
  if (kid.unlockAll) return null;
  const items = [...AVATARS.map(([e, at]) => ({ label: e, at })), ...THEMES.map((t) => ({ label: `${t.emoji} ${t.name}`, at: t.at }))];
  return items.filter((x) => x.at > days).sort((a, b) => a.at - b.at)[0] || null;
}

/* ---------- Stickers and the week ---------- */

const STICKERS = ['🌟', '🦄', '🌈', '🍭', '🐞', '🦋', '🚗', '🦕', '🍓', '🎈', '🐳', '🌻', '🍩', '🚂', '🐥', '🎉'];
export function stickerFor(choreId, dateKey) {
  let h = 0;
  for (const ch of choreId + dateKey) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return STICKERS[h % STICKERS.length];
}

// Sunday-to-Saturday this week, with whether each day was finished, for the sticker chart.
export function weekChart(state, kidId, checked = checkedSet(state)) {
  const start = startOfWeek(new Date());
  return Array.from({ length: 7 }, (_, i) => {
    const key = toKey(addDays(start, i));
    return { key, date: addDays(start, i), result: key > todayKey() ? 'future' : dayResult(state, checked, kidId, key) };
  });
}

// The family goal counts every chore either kid finishes this week.
// The family goal counts finished parts of the day: each time either kid finishes every chore in Morning, After School or Evening.
// A goal can set a different target for one week (weekTargets: { '<Sunday date>': n }), e.g. a short first week.
export function familyProgress(state) {
  const goal = (state.familyGoals || [])[0];
  if (!goal) return null;
  const weekKey = toKey(startOfWeek(new Date()));
  const target = goal.weekTargets?.[weekKey] ?? goal.target;
  if (!target) return null;
  const start = [weekKey, choreStart(state)].sort().pop();
  const today = todayKey();
  const checked = checkedSet(state);
  let done = 0;
  for (let d = fromKey(start); toKey(d) <= today && toKey(d) < toKey(addDays(fromKey(weekKey), 7)); d = addDays(d, 1)) {
    const key = toKey(d);
    for (const kid of state.kids) {
      for (const [section] of SECTIONS) {
        const due = choresDue(state.chores, kid.id, key, section);
        if (due.length && due.every((c) => checked.has(checkKey(c.id, key)))) done += 1;
      }
    }
  }
  return { ...goal, target, done: Math.min(done, target), reached: done >= target };
}

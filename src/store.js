import { useCallback, useEffect, useRef, useState } from 'react';

const SAVE_DELAY_MS = 300;
const MERGE_MS = 1000; // changes to the same thing this close together undo as one
const MAX_HISTORY = 100;

// randomUUID only exists on newer browsers, and only over https or on this Mac; build one by hand otherwise.
export const newId = () => {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  const b = c?.getRandomValues ? c.getRandomValues(new Uint8Array(16)) : Uint8Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

const POLL_MS = 4000; // how often to look for changes made on another device
const NET_TIMEOUT_MS = 8000; // a sleeping computer never answers, so give up waiting after this long

// "Can't reach Home Hub" (the computer is asleep or off, or the Wi-Fi dropped), as opposed to the server saying no.
const offlineError = () => Object.assign(new Error('Can’t reach Home Hub'), { offline: true });
function netFetch(url, opts) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(offlineError()), NET_TIMEOUT_MS);
    fetch(url, opts).then(
      (res) => { clearTimeout(timer); resolve(res); },
      () => { clearTimeout(timer); reject(offlineError()); },
    );
  });
}

// A copy of the data kept on this device, so it keeps working while Home Hub can't be reached.
const readCache = (name) => { try { return JSON.parse(localStorage.getItem(name)); } catch { return null; } };
const writeCache = (name, data) => { try { localStorage.setItem(name, JSON.stringify(data)); } catch { /* storage full or blocked */ } };

// Saves one collection. `version` is the version this device last saw; the server refuses (409) if it has moved on.
async function save(key, value, version, { keepalive = false } = {}) {
  const res = await netFetch(`/api/state/${key}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...(version != null ? { 'X-Base-Version': String(version) } : {}) },
    body: JSON.stringify(value),
    keepalive,
  });
  if (res.status === 409) return { conflict: await res.json() };
  if (!res.ok) throw new Error(`Save failed (${res.status})`);
  return res.json();
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const idOf = (x) => (isObj(x) && x.id != null ? `id:${x.id}` : `v:${JSON.stringify(x)}`);

// Three-way merge of a collection: `base` is what this device started from, `mine` has this device's changes,
// `theirs` is what's on the server now (with another device's changes). Each side's additions, removals and
// edits are kept; if both edited the same record, fields this device changed win and the rest come from theirs.
export function merge3(base, mine, theirs) {
  if (!Array.isArray(base) || !Array.isArray(mine) || !Array.isArray(theirs)) return mine;
  const B = new Map(base.map((x) => [idOf(x), x]));
  const M = new Map(mine.map((x) => [idOf(x), x]));
  const out = [];
  const seen = new Set();
  for (const t of theirs) {
    const id = idOf(t);
    seen.add(id);
    if (B.has(id) && !M.has(id)) continue; // removed here
    const m = M.get(id);
    if (m === undefined || same(m, B.get(id))) { out.push(t); continue; } // not touched here
    if (isObj(m) && isObj(t) && isObj(B.get(id))) {
      const b = B.get(id);
      const merged = { ...t };
      for (const k of new Set([...Object.keys(m), ...Object.keys(b)])) {
        if (!same(m[k], b[k])) { if (m[k] === undefined) delete merged[k]; else merged[k] = m[k]; }
      }
      out.push(merged);
    } else out.push(m);
  }
  for (const m of mine) {
    const id = idOf(m);
    if (!seen.has(id) && !B.has(id)) out.push(m); // added here
  }
  return out;
}

// Loads app data from the local server and saves each collection (debounced) when it changes.
// Other devices' changes are picked up every few seconds, and saves never overwrite them.
// Options:
// - scope: 'kids' loads only the kids' chore data.
// - cache: a name to keep a copy on this device under. Then the app opens and keeps working while Home Hub
//   can't be reached: changes wait on the device and are merged in once it's back (`offline` says when).
export function useStore({ scope = null, cache = null } = {}) {
  const stateUrl = `/api/state?v=2${scope ? `&scope=${scope}` : ''}`;
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const [offline, setOffline] = useState(false);
  const latest = useRef(null);
  const timers = useRef({});
  const base = useRef({}); // per collection: what the server had when this device last synced it
  const versions = useRef({});
  const knownRev = useRef(null);
  const saving = useRef({});
  const dirty = useRef(new Set()); // collections changed here that the server doesn't have yet

  const persist = () => {
    if (cache && latest.current) writeCache(cache, { state: latest.current, base: base.current, versions: versions.current, dirty: [...dirty.current] });
  };

  // Take in what the server has now. Collections changed here and not yet saved are merged with it, not replaced.
  const reconcile = (data) => {
    const changes = {};
    for (const [key, version] of Object.entries(data.versions)) {
      if (latest.current && key in latest.current && version === versions.current[key]) continue;
      const theirs = data.state[key];
      const pending = latest.current && (timers.current[key] || saving.current[key] || dirty.current.has(key));
      changes[key] = pending ? merge3(base.current[key], latest.current[key], theirs) : theirs;
      base.current[key] = theirs;
      versions.current[key] = version;
    }
    knownRev.current = data.rev;
    if (!latest.current || Object.keys(changes).length) {
      latest.current = { ...latest.current, ...changes };
      setState(latest.current);
    }
    persist();
  };

  // Save one collection; if another device saved it first, merge both sets of changes and try again.
  const flushKey = useCallback(async (key) => {
    if (saving.current[key]) { saving.current[key] = 'again'; return; }
    saving.current[key] = true;
    try {
      for (let tries = 0; tries < 5; tries++) {
        const value = latest.current[key];
        const r = await save(key, value, versions.current[key]);
        if (!r.conflict) {
          base.current[key] = value;
          versions.current[key] = r.version;
          if (latest.current[key] === value) dirty.current.delete(key);
          break;
        }
        const { value: theirs, version } = r.conflict;
        const merged = merge3(base.current[key], latest.current[key], theirs);
        base.current[key] = theirs;
        versions.current[key] = version;
        latest.current = { ...latest.current, [key]: merged };
        setState(latest.current);
        if (same(merged, theirs)) { dirty.current.delete(key); break; }
      }
      setError(null);
      setOffline(false);
    } catch (err) {
      // Can't reach Home Hub: the change stays on this device and is sent once it's back.
      if (err.offline && cache) setOffline(true);
      else setError(`${err.message} — your last change may not be saved.`);
    } finally {
      persist();
      const again = saving.current[key] === 'again';
      saving.current[key] = false;
      if (again) flushKey(key);
    }
  }, []);

  // Send changes that couldn't be saved earlier.
  const flushDirty = () => {
    for (const key of dirty.current) if (!timers.current[key] && !saving.current[key]) flushKey(key);
  };

  const load = () => netFetch(stateUrl)
    .then((res) => {
      if (!res.ok) throw new Error(`Could not load data (${res.status})`);
      return res.json();
    })
    .then((data) => {
      reconcile(data);
      setError(null);
      setOffline(false);
      flushDirty();
    })
    .catch((err) => {
      if (latest.current) setOffline(true);
      else setError(`${err.message}. Is the server running? Try "npm run dev".`);
    });

  useEffect(() => {
    // Start from the copy on this device (instantly, even if Home Hub is asleep), then catch up with the server.
    const saved = cache && readCache(cache);
    if (saved && saved.state) {
      base.current = saved.base || {};
      versions.current = saved.versions || {};
      dirty.current = new Set(saved.dirty || []);
      latest.current = saved.state;
      setState(saved.state);
    }
    load();
  }, []);

  // Look for changes from other devices: cheap revision check, then reload only what changed. Also the moment
  // Home Hub is reachable again, send anything changed here while it wasn't.
  useEffect(() => {
    let stopped = false;
    async function poll() {
      if (stopped || document.hidden) return;
      if (!latest.current) { load(); return; }
      try {
        const { rev } = await (await netFetch('/api/rev')).json();
        setOffline(false);
        if (rev !== knownRev.current) reconcile(await (await netFetch(stateUrl)).json());
        flushDirty();
      } catch {
        if (cache) setOffline(true);
      }
    }
    const timer = setInterval(poll, POLL_MS);
    const onShow = () => { if (!document.hidden) poll(); };
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('focus', onShow);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener('focus', onShow);
    };
  }, []);

  // Flush pending saves if the tab is closed mid-debounce.
  useEffect(() => {
    const flush = () => {
      persist();
      for (const [key, timer] of Object.entries(timers.current)) {
        clearTimeout(timer);
        save(key, latest.current[key], versions.current[key], { keepalive: true }).catch(() => {});
      }
      timers.current = {};
    };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, []);

  // Write new values for some collections, then save each one shortly after.
  const apply = useCallback((changes) => {
    latest.current = { ...latest.current, ...changes };
    setState(latest.current);
    for (const key of Object.keys(changes)) {
      dirty.current.add(key);
      clearTimeout(timers.current[key]);
      timers.current[key] = setTimeout(() => {
        delete timers.current[key];
        flushKey(key);
      }, SAVE_DELAY_MS);
    }
    persist();
  }, [flushKey]);

  // Undo history. Each step remembers what the collections it touched looked like before. Changes made together
  // (one click that updates several things) are one step, and quick repeated changes to the same thing (typing a
  // name) merge into one step too.
  const undoStack = useRef([]);
  const redoStack = useRef([]);
  const sameAction = useRef(false);
  const [historySize, setHistorySize] = useState({ undo: 0, redo: 0 });
  const syncHistory = () => setHistorySize({ undo: undoStack.current.length, redo: redoStack.current.length });

  const update = useCallback((key, fn, { history = true } = {}) => {
    const before = latest.current[key];
    const value = fn(before);
    if (value === before) return;
    if (history) {
      const now = Date.now();
      const top = undoStack.current[undoStack.current.length - 1];
      const keys = top && Object.keys(top.before);
      const typing = top && keys.length === 1 && keys[0] === key && now - top.at < MERGE_MS;
      if (top && (sameAction.current || typing)) {
        if (!(key in top.before)) top.before[key] = before;
        top.at = now;
      } else {
        undoStack.current = [...undoStack.current.slice(-(MAX_HISTORY - 1)), { before: { [key]: before }, at: now }];
      }
      redoStack.current = [];
      sameAction.current = true;
      queueMicrotask(() => { sameAction.current = false; });
      syncHistory();
    }
    apply({ [key]: value });
  }, [apply]);

  // Move one step between the stacks, putting back what it remembers and keeping what's there now for the way back.
  const travel = useCallback((from, to) => {
    const step = from.current.pop();
    if (!step) return;
    const now = Object.fromEntries(Object.keys(step.before).map((k) => [k, latest.current[k]]));
    to.current.push({ before: now, at: 0 });
    apply(step.before);
    syncHistory();
  }, [apply]);
  const undo = useCallback(() => travel(undoStack, redoStack), [travel]);
  const redo = useCallback(() => travel(redoStack, undoStack), [travel]);

  // ⌘Z / Ctrl+Z undoes, ⇧⌘Z / Ctrl+Y redoes. While you're in the middle of typing in a box, the box's own undo
  // is left alone; once you've pressed Enter or just clicked into a box, ⌘Z undoes the app's last change.
  useEffect(() => {
    let typedIn = null;
    const onInput = (e) => { typedIn = e.target; };
    const onFocus = () => { typedIn = null; };
    const onKey = (e) => {
      if (e.key === 'Enter') typedIn = null;
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k !== 'z' && k !== 'y') return;
      const el = document.activeElement;
      const typingInBox = el?.isContentEditable || el?.tagName === 'TEXTAREA'
        || (el?.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'range', 'color'].includes(el.type));
      if (typingInBox && typedIn === el) return;
      e.preventDefault();
      if (k === 'y' || e.shiftKey) redo();
      else undo();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('input', onInput, true);
    document.addEventListener('focusin', onFocus);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('input', onInput, true);
      document.removeEventListener('focusin', onFocus);
    };
  }, [undo, redo]);

  return { state, update, error, offline, undo, redo, canUndo: historySize.undo > 0, canRedo: historySize.redo > 0 };
}

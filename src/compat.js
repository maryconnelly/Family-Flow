// Support for older tablets (the family iPad is on iOS 12 / Safari 12, which has no pointer events).

export const HAS_POINTER = typeof window !== 'undefined' && 'PointerEvent' in window;

// Old Safari fires a mouse event right after each touch; ignore those so a tap doesn't count twice.
let lastTouch = 0;
const touched = () => { lastTouch = Date.now(); };
const fromMouse = () => Date.now() - lastTouch < 800;

// Props that call `fn` the moment a finger (or mouse) goes down.
export function onPress(fn) {
  if (HAS_POINTER) return { onPointerDown: fn };
  return {
    onTouchStart: (e) => { touched(); fn(e); },
    onMouseDown: (e) => { if (!fromMouse()) fn(e); },
  };
}

// Props for press-and-hold: `start` when pressed, `stop` when let go or dragged off.
export function onHold(start, stop) {
  if (HAS_POINTER) return { onPointerDown: start, onPointerUp: stop, onPointerLeave: stop };
  return {
    onTouchStart: (e) => { touched(); start(e); },
    onTouchEnd: stop,
    onTouchCancel: stop,
    onMouseDown: (e) => { if (!fromMouse()) start(e); },
    onMouseUp: (e) => { if (!fromMouse()) stop(e); },
    onMouseLeave: (e) => { if (!fromMouse()) stop(e); },
  };
}

// Document-level "pressed somewhere" events (for closing menus).
export const PRESS_EVENTS = HAS_POINTER ? ['pointerdown'] : ['touchstart', 'mousedown'];

// Emoji newer than the device knows show up as an empty box (iOS 12 has no 🪥, for example).
// Swap those for an older look-alike, or a star.
const EMOJI_STANDINS = { '🪥': '🦷', '🪣': '🧽', '🪴': '🌱', '🫧': '🧼', '🪟': '🏠', '🪑': '💺', '🦮': '🐕', '🪒': '🧔', '🧺': '👕', '🪜': '🔧', '🛝': '🎠', '🪀': '🎲', '🪁': '🎈', '🩲': '👕', '🩳': '👖', '🥱': '😴', '🧇': '🥞', '🧈': '🍞', '🧃': '🥤', '🧊': '🥤', '🦦': '🐟', '🦥': '🐢', '🦨': '🐍', '🪐': '🌍' };
const emojiCache = new Map();
let canvasCtx;
let tofu;
const tofuFor = {};

// Emoji 12+ (2019) arrived in iOS 13.2. On older iOS, anything from those additions can't be drawn.
const iosVersion = (() => {
  const m = typeof navigator !== 'undefined' && /(?:iPhone|iPad|iPod).*? OS (\d+)_(\d+)/.exec(navigator.userAgent);
  return m ? Number(m[1]) + Number(m[2]) / 100 : null;
})();
// Code point ranges added in Emoji 12 and later.
const NEW_EMOJI = [[0x1fa70, 0x1faff], [0x1f971, 0x1f972], [0x1f977, 0x1f97b], [0x1f9a3, 0x1f9a4], [0x1f9a5, 0x1f9af],
  [0x1f9ba, 0x1f9bf], [0x1f9c3, 0x1f9cb], [0x1f9cd, 0x1f9cf], [0x1f6d5, 0x1f6d7], [0x1f6fa, 0x1f6fc], [0x1f7e0, 0x1f7eb], [0x1f90c, 0x1f90f], [0x1f93f, 0x1f93f]];
function tooNew(emoji) {
  if (iosVersion == null || iosVersion >= 13.02) return false;
  for (const ch of emoji) {
    const cp = ch.codePointAt(0);
    if (NEW_EMOJI.some(([a, b]) => cp >= a && cp <= b)) return true;
  }
  return false;
}
function draw(text) {
  canvasCtx ??= Object.assign(document.createElement('canvas'), { width: 40, height: 40 }).getContext('2d');
  const c = canvasCtx;
  c.clearRect(0, 0, 40, 40);
  c.font = '32px sans-serif';
  c.fillStyle = '#000';
  c.textBaseline = 'top';
  c.fillText(text, 0, 0);
  return c.getImageData(0, 0, 40, 40).data;
}
// Compare with how the device draws a character it doesn't have (U+1FAFF is unassigned, in the same block as the newest emoji).
function canDraw(emoji) {
  if (!emoji) return false;
  if (emojiCache.has(emoji)) return emojiCache.get(emoji);
  let ok = true;
  try {
    if (tooNew(emoji)) {
      emojiCache.set(emoji, false);
      return false;
    }
    // Ask for the color version of symbols like ☀, and draw the "missing" reference the same way so they compare fairly.
    const vs = emoji.includes('\ufe0f') ? '' : '\ufe0f';
    tofu = tofuFor[vs] ??= draw(`\u{1FAFF}${vs}`);
    const d = draw(`${emoji}${vs}`);
    let blank = true;
    let same = true;
    for (let i = 0; i < d.length; i++) {
      if (d[i] !== tofu[i]) same = false;
      if (i % 4 === 3 && d[i] > 0) blank = false;
      if (!same && !blank) break;
    }
    ok = !same && !blank;
  } catch {
    ok = true;
  }
  emojiCache.set(emoji, ok);
  return ok;
}
const swap = (e) => (canDraw(e) ? e : canDraw(EMOJI_STANDINS[e]) ? EMOJI_STANDINS[e] : '⭐');
// Checks each space-separated picture (old Safari's regex data doesn't know the newest emoji, so no \p{} matching here).
export const safeEmoji = (text) => (text ? text.split(/(\s+)/).map((part) => (/^\s*$/.test(part) ? part : swap(part))).join('') : text);

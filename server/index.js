import express from 'express';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ImportError, importRecipe } from './recipeImport.js';
import { KID_READ, KID_WRITE, createAuth, isLocal } from './auth.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DATA_DIR = path.join(ROOT, 'data');
const DATA_FILE = path.join(DATA_DIR, 'homehub.json');
const DIST_DIR = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT) || 3001;

// Each key is a top-level array the client reads and replaces as a whole.
const KEYS = ['lists', 'todos', 'recipes', 'meals', 'groceries', 'kids', 'chores', 'choreChecks', 'stepChecks', 'screenChecks', 'starLedger', 'rewards', 'familyGoals', 'advent', 'choreSettings', 'giftPeople', 'gifts', 'giftOccasions',
  'budgetAccounts', 'budgetGroups', 'budgetCategories', 'budgetAssigned', 'budgetTransactions', 'budgetPaychecks', 'budgetRecurring', 'events'];

// Starter categories for the budget; rename or delete them in the app.
const STARTER_BUDGET = {
  'Bills': ['Rent / Mortgage', 'Utilities', 'Phone', 'Internet', 'Insurance'],
  'Everyday': ['Groceries', 'Gas & Transportation', 'Household', 'Medical'],
  'Kids': ['School', 'Activities', 'Clothes'],
  'Fun': ['Dining Out', 'Entertainment', 'Gifts'],
  'Savings': ['Emergency Fund', 'Vacation', 'Christmas'],
};

function defaultState() {
  return {
    lists: [{ id: 'inbox', name: 'Inbox' }],
    todos: [],
    recipes: [],
    meals: [],
    groceries: [],
    kids: [
      { id: 'kid1', name: 'Kid 1' },
      { id: 'kid2', name: 'Kid 2' },
    ],
    chores: [],
    choreChecks: [],
    stepChecks: [], // steps finished inside a chore, per day
    screenChecks: [], // screen-time tidy-ups a kid checked off: { kidId, date, section, item }
    starLedger: [], // stars earned, bonuses, and rewards asked for / approved
    rewards: [
      { id: 'reward1', emoji: '📱', name: '10 minutes of tablet', cost: 5 },
      { id: 'reward2', emoji: '🍪', name: 'Special snack', cost: 5 },
      { id: 'reward3', emoji: '🎲', name: 'Play a game with a grown-up', cost: 8 },
      { id: 'reward4', emoji: '🌙', name: '15 minutes later bedtime', cost: 12 },
      { id: 'reward5', emoji: '🎬', name: 'Pick the family movie', cost: 20 },
      { id: 'reward6', emoji: '🍕', name: 'Pick what\'s for dinner', cost: 25 },
      { id: 'reward7', emoji: '🧸', name: 'Small toy', cost: 60 },
    ],
    familyGoals: [{ id: 'family', target: 30, reward: '🍕 Family pizza night' }],
    choreSettings: [], // [{ startDate }]: the day the kids' chart officially started
    advent: [], // advent planner, one entry per December day: { year, day, emoji, activity, note, done }
    giftPeople: [],
    gifts: [],
    giftOccasions: [], // holidays added as Gifts tabs before any gift uses them
    budgetAccounts: [],
    budgetGroups: Object.keys(STARTER_BUDGET).map((name, i) => ({ id: `group${i + 1}`, name })),
    budgetCategories: Object.values(STARTER_BUDGET).flatMap((names, i) =>
      names.map((name, j) => ({ id: `cat${i + 1}-${j + 1}`, groupId: `group${i + 1}`, name, target: null })),
    ),
    budgetAssigned: [],
    budgetTransactions: [],
    budgetRecurring: [],
    events: [], // events added on the hub's own calendar
    budgetPaychecks: [
      { id: 'pay1', name: 'Paycheck 1', day: 1, amount: 0 },
      { id: 'pay2', name: 'Paycheck 2', day: 15, amount: 0 },
    ],
  };
}

async function load() {
  try {
    return { ...defaultState(), ...JSON.parse(await fs.readFile(DATA_FILE, 'utf8')) };
  } catch (err) {
    if (err.code === 'ENOENT') return defaultState();
    throw err;
  }
}

let state = await load();

// Serialize writes and replace the file atomically so a crash can't leave half-written JSON.
let writeQueue = Promise.resolve();
function persist() {
  const write = writeQueue.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${DATA_FILE}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(state, null, 2));
    await fs.rename(tmp, DATA_FILE);
  });
  writeQueue = write.catch(() => {});
  return write;
}

const app = express();
app.use(express.json({ limit: '5mb' }));

// Note the first visit from each other device, to help troubleshoot the family tablet.
const seen = new Set();
app.use((req, _res, next) => {
  const ip = req.socket.remoteAddress;
  if (!isLocal(req) && !seen.has(ip)) { seen.add(ip); console.log(`Visit from ${ip}: ${req.method} ${req.url} (${req.headers['user-agent'] || 'unknown browser'})`); }
  next();
});

const auth = await createAuth(DATA_DIR, PORT);
auth.routes(app);

// Every save bumps a revision number, and each collection remembers the revision it was last saved at. Devices poll
// /api/rev to notice changes from other devices, and send the version they started from with each save so the
// server can refuse a save based on stale data (the device then merges and tries again) instead of overwriting.
let rev = Date.now();
const versions = Object.fromEntries(KEYS.map((k) => [k, rev]));
const visibleKeys = (req) => (auth.fullAccess(req) ? KEYS : KID_READ);

app.get('/api/rev', (_req, res) => res.json({ rev }));

// Devices that haven't entered the grown-up PIN only see (and change) the kids' chore data.
// ?scope=kids returns just the chore chart's data (smaller, and it's what the tablet keeps a copy of).
app.get('/api/state', (req, res) => {
  const scoped = req.query.scope === 'kids';
  const keys = scoped ? KID_READ : visibleKeys(req);
  const data = auth.fullAccess(req) && !scoped ? state : Object.fromEntries(keys.map((k) => [k, state[k]]));
  if (req.query.v !== '2') return res.json(data);
  res.json({ state: data, versions: Object.fromEntries(keys.map((k) => [k, versions[k]])), rev });
});

app.put('/api/state/:key', async (req, res) => {
  const { key } = req.params;
  if (!KEYS.includes(key)) return res.status(404).json({ error: `Unknown key "${key}"` });
  if (!auth.fullAccess(req) && !KID_WRITE.includes(key)) return res.status(403).json({ error: 'Grown-ups only.' });
  if (!Array.isArray(req.body)) return res.status(400).json({ error: 'Body must be an array' });
  const base = req.get('X-Base-Version');
  if (base && Number(base) !== versions[key]) return res.status(409).json({ value: state[key], version: versions[key], rev });
  state = { ...state, [key]: req.body };
  versions[key] = ++rev;
  try {
    await persist();
    res.json({ ok: true, version: versions[key], rev });
  } catch (err) {
    console.error('Failed to save data:', err);
    res.status(500).json({ error: 'Failed to save data' });
  }
});

app.post('/api/import-recipe', async (req, res) => {
  if (!auth.fullAccess(req)) return res.status(403).json({ error: 'Grown-ups only.' });
  try {
    res.json(await importRecipe(req.body?.url));
  } catch (err) {
    if (err instanceof ImportError) return res.status(422).json({ error: err.message });
    console.error('Recipe import failed:', err);
    res.status(500).json({ error: 'Something went wrong reading that page.' });
  }
});

if (process.env.NODE_ENV === 'production' && existsSync(DIST_DIR)) {
  // The page itself is never cached (so tablets pick up updates right away); the hashed /assets files can be.
  const noCache = (res) => res.setHeader('Cache-Control', 'no-cache');
  app.use(express.static(DIST_DIR, { setHeaders: (res, file) => { if (file.endsWith('.html') || file.endsWith('.webmanifest')) noCache(res); } }));
  // The kids' chore chart gets its own name and home screen icon written into the page (iOS 12 ignores ones added later by script).
  const KIDS_HEAD = '<title>Chore Chart</title>\n    <link rel="apple-touch-icon" href="/kids-icon.png" />\n    <link rel="manifest" href="/kids.webmanifest" />';
  app.get(/^\/kids\/?$/, async (_req, res) => {
    noCache(res);
    const html = await fs.readFile(path.join(DIST_DIR, 'index.html'), 'utf8');
    res.type('html').send(html
      .replace('<html lang="en">', '<html lang="en" manifest="/kids.appcache">')
      .replace('<title>Home Hub</title>', KIDS_HEAD)
      .replace('content="Home Hub"', 'content="Chores"'));
  });
  // The tablet keeps the chore chart's page and files (iOS 12's application cache; it works over plain http, unlike
  // newer offline features), so it still opens while this Mac is asleep. The build fingerprint changes with every
  // build, which tells the tablet to fetch the new version. Data never goes in here; the API is always live.
  app.get('/kids.appcache', async (_req, res) => {
    noCache(res);
    const html = await fs.readFile(path.join(DIST_DIR, 'index.html'), 'utf8');
    const assets = (await fs.readdir(path.join(DIST_DIR, 'assets'))).sort().map((f) => `/assets/${f}`);
    const files = ['/kids', ...assets, '/kids-icon.png'];
    const build = crypto.createHash('sha256').update(html + files.join()).digest('hex').slice(0, 16);
    res.type('text/cache-manifest').send(`CACHE MANIFEST\n# build ${build}\n${files.join('\n')}\n\nNETWORK:\n*\n`);
  });
  app.get('*', (_req, res) => { noCache(res); res.sendFile(path.join(DIST_DIR, 'index.html')); });
}

// Listen on the home network too, so the family tablet can open the kids' chore chart (/kids).
// Other devices need the grown-up PIN for anything else; see auth.js. Data stays on this Mac.
app.listen(PORT, () => {
  console.log(`Home Hub listening on http://localhost:${PORT} and your home network (data: ${DATA_FILE})`);
});

// The tablet can only reach Home Hub while this Mac is awake. While the server runs and the Mac is plugged in,
// keep it from going to sleep on its own (the screen can still turn off; closing the lid still sleeps).
// caffeinate exits by itself when the server stops.
if (process.platform === 'darwin' && process.env.NODE_ENV === 'production') {
  try {
    spawn('caffeinate', ['-s', '-w', String(process.pid)], { stdio: 'ignore' }).on('error', () => {}).unref();
  } catch {
    // Not available; the Mac's own sleep settings apply.
  }
}

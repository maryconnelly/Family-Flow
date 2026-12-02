import express from 'express';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ImportError, importRecipe } from './recipeImport.js';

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

app.get('/api/state', (_req, res) => res.json(state));

app.put('/api/state/:key', async (req, res) => {
  const { key } = req.params;
  if (!KEYS.includes(key)) return res.status(404).json({ error: `Unknown key "${key}"` });
  if (!Array.isArray(req.body)) return res.status(400).json({ error: 'Body must be an array' });
  state = { ...state, [key]: req.body };
  try {
    await persist();
    res.json({ ok: true });
  } catch (err) {
    console.error('Failed to save data:', err);
    res.status(500).json({ error: 'Failed to save data' });
  }
});

app.post('/api/import-recipe', async (req, res) => {
  try {
    res.json(await importRecipe(req.body?.url));
  } catch (err) {
    if (err instanceof ImportError) return res.status(422).json({ error: err.message });
    console.error('Recipe import failed:', err);
    res.status(500).json({ error: 'Something went wrong reading that page.' });
  }
});

if (process.env.NODE_ENV === 'production' && existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (_req, res) => res.sendFile(path.join(DIST_DIR, 'index.html')));
}

// Bind to localhost only: this is a personal app and the data never leaves your machine.
app.listen(PORT, '127.0.0.1', () => {
  console.log(`Home Hub API listening on http://localhost:${PORT} (data: ${DATA_FILE})`);
});

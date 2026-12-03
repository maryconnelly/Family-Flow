// Grown-up PIN for devices on the home Wi-Fi.
// - This Mac (localhost) always has full access.
// - Other devices get full access after entering the PIN once (a long-lived cookie remembers them).
// - Without the PIN, other devices can only use the kids' chore chart: they read and write chore data, nothing else.
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const COOKIE = 'hh_device';
const YEAR = 365 * 24 * 60 * 60;

// What the kids' chore chart needs to read, and the only things it may change.
export const KID_READ = ['kids', 'chores', 'choreChecks', 'stepChecks', 'screenChecks', 'starLedger', 'rewards', 'familyGoals', 'choreSettings'];
export const KID_WRITE = ['kids', 'choreChecks', 'stepChecks', 'screenChecks', 'starLedger'];

const LOCAL = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
export const isLocal = (req) => LOCAL.has(req.socket.remoteAddress);

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const scrypt = (pin, salt) => crypto.scryptSync(pin, salt, 32).toString('hex');
const sameHex = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));

function cookieToken(req) {
  const m = (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`));
  return m ? m[1] : null;
}

// Addresses the tablet can use to reach this Mac.
function lanAddresses(port) {
  let host = os.hostname().split('.')[0];
  try {
    if (process.platform === 'darwin') host = execFileSync('scutil', ['--get', 'LocalHostName'], { encoding: 'utf8' }).trim() || host;
  } catch {
    // Fall back to the plain host name.
  }
  const ips = Object.values(os.networkInterfaces()).flat().filter((n) => n && n.family === 'IPv4' && !n.internal).map((n) => n.address);
  return [`http://${host}.local:${port}`, ...ips.map((ip) => `http://${ip}:${port}`)];
}

export async function createAuth(dataDir, port) {
  const file = path.join(dataDir, 'auth.json');
  let auth = { salt: null, pinHash: null, tokens: [] };
  try {
    auth = { ...auth, ...JSON.parse(await fs.readFile(file, 'utf8')) };
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  const save = async () => {
    await fs.mkdir(dataDir, { recursive: true });
    await fs.writeFile(file, JSON.stringify(auth, null, 2), { mode: 0o600 });
  };

  const hasToken = (req) => {
    const t = cookieToken(req);
    return Boolean(t) && auth.tokens.includes(sha256(t));
  };
  const fullAccess = (req) => isLocal(req) || hasToken(req);

  // Slow down guessing: after 5 wrong PINs from one device, wait a minute.
  const misses = new Map();
  const lockedOut = (ip) => {
    const m = misses.get(ip);
    return m && m.count >= 5 && Date.now() - m.at < 60_000;
  };

  function routes(app) {
    app.get('/api/auth/status', (req, res) => {
      const full = fullAccess(req);
      res.json({ full, local: isLocal(req), pinSet: Boolean(auth.pinHash), ...(full ? { addresses: lanAddresses(port), devices: auth.tokens.length } : {}) });
    });

    app.post('/api/auth/unlock', async (req, res) => {
      const ip = req.socket.remoteAddress;
      if (!auth.pinHash) return res.status(409).json({ error: 'No grown-up PIN has been set yet. Set one on the Home Hub computer.' });
      if (lockedOut(ip)) return res.status(429).json({ error: 'Too many tries. Wait a minute and try again.' });
      const pin = String(req.body?.pin ?? '');
      if (!sameHex(scrypt(pin, auth.salt), auth.pinHash)) {
        const m = misses.get(ip);
        misses.set(ip, { count: (m && Date.now() - m.at < 60_000 ? m.count : 0) + 1, at: Date.now() });
        return res.status(401).json({ error: 'That PIN isn’t right.' });
      }
      misses.delete(ip);
      const token = crypto.randomBytes(32).toString('hex');
      auth.tokens.push(sha256(token));
      await save();
      res.setHeader('Set-Cookie', `${COOKIE}=${token}; Max-Age=${YEAR}; Path=/; HttpOnly; SameSite=Strict`);
      res.json({ ok: true });
    });

    // Forget this device (it goes back to kids-only).
    app.post('/api/auth/lock', async (req, res) => {
      const t = cookieToken(req);
      if (t) {
        auth.tokens = auth.tokens.filter((h) => h !== sha256(t));
        await save();
      }
      res.setHeader('Set-Cookie', `${COOKIE}=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict`);
      res.json({ ok: true });
    });

    // Set or change the PIN (needs full access). `forgetDevices` signs out every other device.
    app.post('/api/auth/pin', async (req, res) => {
      if (!fullAccess(req)) return res.status(403).json({ error: 'Grown-ups only.' });
      const pin = String(req.body?.pin ?? '');
      if (!/^\d{4,8}$/.test(pin)) return res.status(400).json({ error: 'Use 4 to 8 digits.' });
      auth.salt = crypto.randomBytes(16).toString('hex');
      auth.pinHash = scrypt(pin, auth.salt);
      const keep = cookieToken(req);
      if (req.body?.forgetDevices) auth.tokens = keep && hasToken(req) ? [sha256(keep)] : [];
      await save();
      res.json({ ok: true });
    });

    app.post('/api/auth/forget-devices', async (req, res) => {
      if (!fullAccess(req)) return res.status(403).json({ error: 'Grown-ups only.' });
      auth.tokens = [];
      await save();
      res.json({ ok: true });
    });
  }

  return { fullAccess, routes };
}

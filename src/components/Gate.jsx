import { useEffect, useState } from 'react';

export async function authStatus() {
  const res = await fetch('/api/auth/status');
  if (!res.ok) throw new Error('Could not reach Home Hub');
  return res.json();
}
async function post(url, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

// Opens the full Home Hub on this Mac, or on another device once the grown-up PIN has been entered there.
export default function Gate({ children }) {
  const [status, setStatus] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { authStatus().then(setStatus, (e) => setErr(e.message)); }, []);
  if (err) return <div className="pin-screen"><p>{err}. Is the Home Hub computer on?</p></div>;
  if (!status) return null;
  return status.full ? children : <PinScreen pinSet={status.pinSet} />;
}

function PinScreen({ pinSet }) {
  const [pin, setPin] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(value) {
    setBusy(true);
    try {
      await post('/api/auth/unlock', { pin: value });
      window.location.reload();
    } catch (e) {
      setMsg(e.message);
      setPin('');
      setBusy(false);
    }
  }
  const press = (d) => {
    if (busy) return;
    setMsg('');
    setPin((p) => (p.length < 8 ? p + d : p));
  };
  return (
    <div className="pin-screen">
      <div className="pin-box">
        <div className="pin-icon">🔒</div>
        <h1>Grown-ups only</h1>
        {!pinSet ? (
          <p>Set a grown-up PIN on the Home Hub computer first (Kids tab → 📱 Family tablet).</p>
        ) : (
          <>
            <p>Enter the grown-up PIN to open Home Hub on this device.</p>
            <div className="pin-dots" aria-label={`${pin.length} digits entered`}>{Array.from({ length: Math.max(4, pin.length) }, (_, i) => <span key={i} className={i < pin.length ? 'on' : ''} />)}</div>
            {msg && <p className="pin-msg" role="alert">{msg}</p>}
            <div className="pin-pad">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <button key={d} type="button" onClick={() => press(d)}>{d}</button>)}
              <button type="button" onClick={() => setPin((p) => p.slice(0, -1))} aria-label="Delete">⌫</button>
              <button type="button" onClick={() => press('0')}>0</button>
              <button type="button" className="go" disabled={pin.length < 4 || busy} onClick={() => submit(pin)} aria-label="Unlock">✓</button>
            </div>
          </>
        )}
        <a className="pin-kids" href="/kids">⭐ Kids' chore chart →</a>
      </div>
    </div>
  );
}

// On the Kids tab: the address for the tablet, and the grown-up PIN.
export function FamilyTablet() {
  const [status, setStatus] = useState(null);
  const [pin, setPin] = useState('');
  const [msg, setMsg] = useState('');
  const refresh = () => authStatus().then(setStatus, () => {});
  useEffect(() => { refresh(); }, []);
  if (!status) return null;

  async function savePin(e) {
    e.preventDefault();
    try {
      await post('/api/auth/pin', { pin });
      setPin('');
      setMsg(status.pinSet ? 'PIN changed.' : 'PIN set.');
      refresh();
    } catch (err) { setMsg(err.message); }
  }
  async function forget() {
    await post('/api/auth/forget-devices');
    setMsg('Every other device will need the PIN again.');
    if (!status.local) window.location.reload();
    else refresh();
  }
  const kidsUrl = status.addresses?.[0] ? `${status.addresses[0]}/kids` : '/kids';
  return (
    <div className="panel family-tablet">
      <div className="panel-head"><h2>📱 Family tablet</h2></div>
      <p className="hint">On the tablet, open this in the browser (on your home Wi-Fi), then use Share → <strong>Add to Home Screen</strong>. It only shows the chore chart.</p>
      <p className="tablet-url"><code>{kidsUrl}</code></p>
      {status.addresses?.length > 1 && <p className="hint">If that doesn't load, try <code>{status.addresses[1]}/kids</code></p>}
      <form className="add-reward" onSubmit={savePin}>
        <span className="hint">{status.pinSet ? 'Change the grown-up PIN' : 'Set a grown-up PIN (needed to open the full Home Hub on other devices)'}</span>
        <input type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
          placeholder="4–8 digits" aria-label="Grown-up PIN" />
        <button className="btn primary" type="submit" disabled={pin.length < 4}>{status.pinSet ? 'Change' : 'Set PIN'}</button>
      </form>
      {msg && <p className="hint">{msg}</p>}
      {status.pinSet && (
        <p className="hint">
          {status.devices} other device{status.devices === 1 ? '' : 's'} unlocked.{' '}
          {status.devices > 0 && <button type="button" className="link-btn" onClick={forget}>Lock all other devices</button>}
          {!status.local && <> · <button type="button" className="link-btn" onClick={() => post('/api/auth/lock').then(() => window.location.reload())}>Lock this device</button></>}
        </p>
      )}
    </div>
  );
}

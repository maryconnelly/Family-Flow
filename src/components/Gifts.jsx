import { useId, useState } from 'react';
import { newId } from '../store.js';

const STATUSES = [
  ['idea', '💡 Idea'],
  ['bought', '🛍️ Bought'],
  ['wrapped', '🎁 Wrapped'],
  ['given', '✅ Given'],
];
const STATUS_ORDER = STATUSES.map(([id]) => id);

const priceOf = (gift) => Number(gift.price) || 0;
const isPurchased = (gift) => gift.status !== 'idea';
const spent = (list) => list.filter(isPurchased).reduce((sum, g) => sum + priceOf(g), 0);
const money = (n) =>
  n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: Number.isInteger(n) ? 0 : 2 });

// Shopping links for a gift. Older gifts saved a single `link` string; it reads as a one-item list.
const linksOf = (gift) => gift.links ?? (gift.link ? [gift.link] : []);
function storeName(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function GiftItem({ gift, occasionsId, hideOccasion, onPatch, onDelete }) {
  const [open, setOpen] = useState(false);
  const links = linksOf(gift);
  const shopLinks = links.filter((l) => l.trim());
  const setLinks = (next) => onPatch({ links: next, link: undefined });
  return (
    <li className={`gift-item status-${gift.status}`}>
      <select
        className={`gift-status status-${gift.status}`}
        value={gift.status}
        onChange={(e) => onPatch({ status: e.target.value })}
        aria-label="Status"
      >
        {STATUSES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
      <div className="gift-main">
        <input
          className="plain gift-idea"
          value={gift.idea}
          aria-label="Gift idea"
          title="Click to edit"
          onChange={(e) => onPatch({ idea: e.target.value })}
        />
        {((gift.occasion && !hideOccasion) || gift.notes || shopLinks.length > 0) && (
          <span className="gift-meta">
            {gift.occasion && !hideOccasion && <span className="gift-occasion">{gift.occasion}</span>}
            {shopLinks.map((url, i) => (
              <a key={i} className="shop-link" href={url} target="_blank" rel="noreferrer" title={url}>
                {storeName(url)} ↗
              </a>
            ))}
            {gift.notes && <span className="muted">{gift.notes}</span>}
          </span>
        )}
      </div>
      <label className="gift-price">
        <span aria-hidden="true">$</span>
        <input
          className="plain"
          inputMode="decimal"
          value={gift.price ?? ''}
          placeholder="—"
          aria-label="Price"
          onChange={(e) => onPatch({ price: e.target.value.replace(/[^\d.]/g, '') })}
        />
      </label>
      <button className="icon-btn subtle" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Details" title="Details">▾</button>
      <button className="icon-btn subtle" onClick={onDelete} aria-label={`Delete ${gift.idea}`} title="Delete">×</button>
      {open && (
        <div className="gift-details">
          <fieldset className="gift-links wide">
            <legend>Shopping links</legend>
            {links.map((url, i) => (
              <div key={i} className="gift-link-row">
                <input
                  type="url"
                  value={url}
                  placeholder="https://…"
                  aria-label={`Shopping link ${i + 1}`}
                  autoFocus={!url && i === links.length - 1}
                  onChange={(e) => setLinks(links.map((l, j) => (j === i ? e.target.value.trim() : l)))}
                />
                <button type="button" className="icon-btn subtle" onClick={() => setLinks(links.filter((_, j) => j !== i))} aria-label={`Remove link ${i + 1}`} title="Remove link">×</button>
              </div>
            ))}
            <button type="button" className="link-btn" onClick={() => setLinks([...links, ''])}>+ Add a link</button>
          </fieldset>
          <label>
            Occasion
            <input list={occasionsId} value={gift.occasion || ''} placeholder="e.g. Christmas 2026" onChange={(e) => onPatch({ occasion: e.target.value })} />
          </label>
          <label className="wide">
            Notes
            <input value={gift.notes || ''} placeholder="Size, color, where to buy…" onChange={(e) => onPatch({ notes: e.target.value })} />
          </label>
          <button type="button" className="btn primary" onClick={() => setOpen(false)}>Done</button>
        </div>
      )}
    </li>
  );
}

function PersonCard({ person, gifts, occasion, occasionsId, onPatchPerson, onDelete, onAddGift, onPatchGift, onDeleteGift, dragClass, dragProps, handleProps }) {
  const [idea, setIdea] = useState('');
  const [price, setPrice] = useState('');
  const sorted = [...gifts].sort(
    (a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || a.createdAt - b.createdAt,
  );
  const budget = Number(person.budget) || 0;
  const personSpent = spent(gifts);
  const bought = gifts.filter(isPurchased).length;

  function add(e) {
    e.preventDefault();
    if (!idea.trim()) return;
    onAddGift({ idea: idea.trim(), price: price.replace(/[^\d.]/g, '') });
    setIdea('');
    setPrice('');
  }

  return (
    <article className={`panel gift-card ${dragClass}`} {...dragProps}>
      <div className="gift-card-head">
        <button type="button" className="drag-handle card-handle" draggable title="Drag to reorder" aria-label={`Reorder ${person.name} (use arrow keys)`} {...handleProps}>
          ⠿
        </button>
        <input
          className="plain title-input"
          value={person.name}
          aria-label="Name"
          onChange={(e) => onPatchPerson({ name: e.target.value })}
        />
        {gifts.length > 0 && <span className="count" title={`${bought} of ${gifts.length} bought`}>{bought}/{gifts.length}</span>}
        <button className="icon-btn subtle" onClick={onDelete} aria-label={`Remove ${person.name}`} title="Remove person">×</button>
      </div>

      <div className="gift-budget">
        <label>
          Budget $
          <input
            className="budget-input"
            inputMode="decimal"
            value={person.budget || ''}
            placeholder="—"
            onChange={(e) => onPatchPerson({ budget: e.target.value.replace(/[^\d.]/g, '') })}
          />
        </label>
        <span className={budget && personSpent > budget ? 'over-budget' : 'muted'}>
          {money(personSpent)} spent{budget ? ` of ${money(budget)}` : ''}
        </span>
        {budget > 0 && (
          <span className="budget-bar" aria-hidden="true">
            <span style={{ width: `${Math.min(100, (personSpent / budget) * 100)}%` }} />
          </span>
        )}
      </div>

      {sorted.length === 0 ? (
        <p className="empty small">No gift ideas{occasion ? ` for ${occasion}` : ''} yet.</p>
      ) : (
        <ul className="gift-list">
          {sorted.map((g) => (
            <GiftItem
              key={g.id}
              gift={g}
              occasionsId={occasionsId}
              hideOccasion={!!occasion}
              onPatch={(p) => onPatchGift(g.id, p)}
              onDelete={() => onDeleteGift(g.id)}
            />
          ))}
        </ul>
      )}

      <form onSubmit={add} className="add-row gift-add">
        <input value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="Add a gift idea…" aria-label={`Gift idea for ${person.name}`} />
        <input className="qty" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="$" aria-label="Price" />
        <button className="btn primary" type="submit">Add</button>
      </form>
    </article>
  );
}

export default function Gifts({ state, update }) {
  const { giftPeople: people, gifts } = state;
  const savedOccasions = state.giftOccasions ?? [];
  const [occasion, setOccasion] = useState(''); // '' shows every occasion
  const [newPerson, setNewPerson] = useState('');
  const [newOccasion, setNewOccasion] = useState('');
  const occasionsId = useId();

  const occasions = [
    ...new Set([...savedOccasions.map((o) => o.name), ...gifts.map((g) => g.occasion?.trim())].filter(Boolean)),
  ].sort();
  const inOccasion = (o) => gifts.filter((g) => !o || g.occasion?.trim() === o);
  const shown = inOccasion(occasion);
  const totalSpent = spent(shown);

  const patchGift = (id, p) => update('gifts', (gs) => gs.map((g) => (g.id === id ? { ...g, ...p } : g)));
  const patchPerson = (id, p) => update('giftPeople', (ps) => ps.map((x) => (x.id === id ? { ...x, ...p } : x)));

  function addPerson(e) {
    e.preventDefault();
    if (!newPerson.trim()) return;
    update('giftPeople', (ps) => [...ps, { id: newId(), name: newPerson.trim(), budget: '' }]);
    setNewPerson('');
  }

  function deletePerson(target) {
    const count = gifts.filter((g) => g.personId === target.id).length;
    if (count && !window.confirm(`Remove ${target.name} and their ${count} gift idea(s)?`)) return;
    update('giftPeople', (ps) => ps.filter((p) => p.id !== target.id));
    update('gifts', (gs) => gs.filter((g) => g.personId !== target.id));
  }

  // Reordering cards: drag a card's handle onto another card (left half drops before it, right half after),
  // or focus the handle and use the arrow keys.
  const [draggingId, setDraggingId] = useState(null);
  const [dropTarget, setDropTarget] = useState(null); // { id, after }
  const endDrag = () => { setDraggingId(null); setDropTarget(null); };

  function movePerson(id, targetId, after) {
    if (id === targetId) return;
    update('giftPeople', (ps) => {
      const moving = ps.find((p) => p.id === id);
      const rest = ps.filter((p) => p.id !== id);
      const at = rest.findIndex((p) => p.id === targetId) + (after ? 1 : 0);
      return [...rest.slice(0, at), moving, ...rest.slice(at)];
    });
  }

  function onHandleKey(e, index) {
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    const neighbor = step && people[index + step];
    if (!neighbor) return;
    e.preventDefault();
    const id = people[index].id;
    movePerson(id, neighbor.id, step > 0);
    requestAnimationFrame(() => document.querySelector(`[data-card="${id}"] .card-handle`)?.focus());
  }

  const dragProps = (p) => ({
    'data-card': p.id,
    onDragOver: (e) => {
      if (!draggingId) return;
      e.preventDefault();
      const rect = e.currentTarget.getBoundingClientRect();
      const after = e.clientX > rect.left + rect.width / 2;
      if (dropTarget?.id !== p.id || dropTarget.after !== after) setDropTarget({ id: p.id, after });
    },
    onDrop: (e) => {
      if (!draggingId) return;
      e.preventDefault();
      if (dropTarget) movePerson(draggingId, dropTarget.id, dropTarget.after);
      endDrag();
    },
  });

  const handleProps = (p, index) => ({
    onDragStart: (e) => {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', p.id);
      e.dataTransfer.setDragImage(e.currentTarget.closest('.gift-card'), 16, 16);
      setDraggingId(p.id);
    },
    onDragEnd: endDrag,
    onKeyDown: (e) => onHandleKey(e, index),
  });

  const dragClass = (p) =>
    [
      draggingId === p.id && 'dragging',
      dropTarget?.id === p.id && draggingId !== p.id && (dropTarget.after ? 'drop-after' : 'drop-before'),
    ].filter(Boolean).join(' ');

  function addOccasion(e) {
    e.preventDefault();
    const name = newOccasion.trim();
    if (!name) return;
    if (!occasions.includes(name)) update('giftOccasions', (os = []) => [...os, { id: newId(), name }]);
    setOccasion(name);
    setNewOccasion('');
  }

  function removeOccasion(name) {
    update('giftOccasions', (os = []) => os.filter((o) => o.name !== name));
    if (occasion === name) setOccasion('');
  }

  function addGift(personId, fields) {
    update('gifts', (gs) => [
      ...gs,
      { id: newId(), personId, ...fields, occasion, status: 'idea', link: '', notes: '', createdAt: Date.now() },
    ]);
  }

  const tab = (value, label) => {
    const list = inOccasion(value);
    const bought = list.filter(isPurchased).length;
    const removable = value && list.length === 0 && savedOccasions.some((o) => o.name === value);
    return (
      <li key={value || 'all'} className="occasion-tab">
        <button className={occasion === value ? 'active' : ''} onClick={() => setOccasion(value)}>
          <span>{label}</span>
          {list.length > 0 && <span className="count" title={`${bought} of ${list.length} bought`}>{bought}/{list.length}</span>}
        </button>
        {removable && (
          <button className="icon-btn subtle remove-tab" onClick={() => removeOccasion(value)} aria-label={`Remove ${value}`} title="Remove holiday">×</button>
        )}
      </li>
    );
  };

  return (
    <section className="split">
      <datalist id={occasionsId}>
        {occasions.map((o) => <option key={o} value={o} />)}
      </datalist>

      <aside className="panel side">
        <h2>Holidays</h2>
        <ul className="nav-list">
          {tab('', 'All gifts')}
          {occasions.map((o) => tab(o, o))}
        </ul>
        <form onSubmit={addOccasion} className="inline-form">
          <input value={newOccasion} onChange={(e) => setNewOccasion(e.target.value)} placeholder="Add a holiday…" />
        </form>
        {totalSpent > 0 && (
          <p className="hint">Spent{occasion ? ` for ${occasion}` : ''}: <strong>{money(totalSpent)}</strong></p>
        )}
      </aside>

      <div className="gift-grid">
        {people.map((p, index) => (
          <PersonCard
            key={p.id}
            dragClass={dragClass(p)}
            dragProps={dragProps(p)}
            handleProps={handleProps(p, index)}
            person={p}
            gifts={shown.filter((g) => g.personId === p.id)}
            occasion={occasion}
            occasionsId={occasionsId}
            onPatchPerson={(patch) => patchPerson(p.id, patch)}
            onDelete={() => deletePerson(p)}
            onAddGift={(fields) => addGift(p.id, fields)}
            onPatchGift={patchGift}
            onDeleteGift={(id) => update('gifts', (gs) => gs.filter((x) => x.id !== id))}
          />
        ))}
        <form onSubmit={addPerson} className="panel gift-card add-person">
          <input value={newPerson} onChange={(e) => setNewPerson(e.target.value)} placeholder="+ Add a person you shop for…" aria-label="Add a person" />
          {people.length === 0 && <p className="hint">Then jot down gift ideas for them as they come to you.</p>}
        </form>
      </div>
    </section>
  );
}

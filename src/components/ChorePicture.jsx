import { safeEmoji } from '../compat.js';
import { useRef, useState } from 'react';
import { splitPicture } from '../kids.js';

// Pictures for chores: one-tap common chores, a searchable built-in library, or your own photo.
// The emoji is kept at the start of the chore's name (as before); an uploaded photo is saved on the chore as `image`.

export const COMMON_CHORES = [
  ['🪥', 'Brush teeth'], ['🛏️', 'Make bed'], ['👕', 'Get dressed'], ['🥣', 'Eat breakfast'], ['🎒', 'Pack backpack'],
  ['👟', 'Put on shoes'], ['🧥', 'Hang up coat'], ['📚', 'Homework'], ['📖', 'Read for 20 minutes'], ['🎹', 'Practice piano'],
  ['🧸', 'Pick up toys'], ['🧺', 'Put laundry away'], ['🧦', 'Socks in the hamper'], ['🍽️', 'Clear your plate'], ['🥄', 'Set the table'],
  ['🧽', 'Wipe the table'], ['🗑️', 'Take out trash'], ['♻️', 'Recycling'], ['🐶', 'Feed the dog'], ['🐱', 'Feed the cat'],
  ['🦮', 'Walk the dog'], ['🪴', 'Water plants'], ['🛁', 'Take a bath'], ['🚿', 'Shower'], ['🧼', 'Wash hands'],
  ['🌙', 'Pajamas on'], ['🚽', 'Go potty'], ['💊', 'Take vitamins'], ['💧', 'Drink water'], ['🧹', 'Sweep'],
  ['🛋️', 'Tidy living room'], ['🚪', 'Clean your room'], ['🙏', 'Say thank you'], ['🤗', 'Be kind to sibling'], ['📵', 'Screens off'],
];

// Built-in picture library: [emoji, search words].
const LIBRARY = [
  ...COMMON_CHORES.map(([e, name]) => [e, name.toLowerCase()]),
  ['😁', 'smile teeth floss'], ['🦷', 'tooth teeth floss dentist'], ['🧴', 'lotion sunscreen soap shampoo'], ['🪮', 'comb brush hair'], ['💇', 'hair haircut comb'],
  ['🧻', 'toilet paper potty bathroom'], ['🛀', 'bath tub wash'], ['🧖', 'towel dry'], ['👚', 'shirt clothes dress'], ['👖', 'pants jeans clothes'],
  ['🩳', 'shorts clothes'], ['👗', 'dress clothes'], ['🧢', 'hat cap'], ['🧤', 'gloves mittens winter'], ['🧣', 'scarf winter'],
  ['🥾', 'boots shoes winter'], ['🩴', 'sandals flip flops'], ['🕶️', 'sunglasses'], ['⌚', 'watch time'], ['⏰', 'alarm clock wake up time'],
  ['🌅', 'morning wake sunrise'], ['☀️', 'sun morning day'], ['🌞', 'good morning sun'], ['😴', 'sleep bed nap tired'], ['🛌', 'bed sleep bedtime'],
  ['🌜', 'night moon bedtime'], ['⭐', 'star good job'], ['🍳', 'breakfast egg cook'], ['🥞', 'pancakes breakfast'], ['🥛', 'milk drink'],
  ['🍎', 'apple snack fruit'], ['🍌', 'banana fruit snack'], ['🥕', 'carrot vegetable veggies'], ['🥦', 'broccoli vegetable veggies eat'], ['🥪', 'sandwich lunch'],
  ['🍱', 'lunch box bento'], ['🥤', 'cup drink'], ['🍴', 'fork knife dinner eat'], ['🧃', 'juice box drink'], ['🍪', 'cookie snack treat'],
  ['🧁', 'cupcake treat baking'], ['🍕', 'pizza dinner'], ['🍝', 'pasta dinner'], ['🥗', 'salad dinner vegetables'], ['🫖', 'kettle tea kitchen'],
  ['🧊', 'ice freezer fridge'], ['🍶', 'bottle water'], ['🫗', 'pour drink spill'], ['🪣', 'bucket mop clean'], ['🧯', 'safety'],
  ['🧹', 'broom sweep clean floor'], ['🪠', 'plunger toilet'], ['🧽', 'sponge dishes wash wipe'], ['🫧', 'bubbles soap wash'], ['🍴', 'silverware dishes'],
  ['🥣', 'bowl dishes cereal'], ['🫙', 'jar kitchen'], ['🗄️', 'drawer cabinet organize'], ['📦', 'box put away organize toys'], ['🧺', 'basket laundry hamper clothes'],
  ['👔', 'fold clothes laundry'], ['🪡', 'sewing'], ['🧷', 'pin'], ['🛒', 'shopping groceries cart help'], ['🪑', 'chair table push in'],
  ['🛋️', 'couch sofa pillows tidy'], ['🖼️', 'picture room'], ['🪟', 'window clean'], ['🚪', 'door room bedroom'], ['🔑', 'keys lock door'],
  ['💡', 'light lights off'], ['🔌', 'charge plug tablet'], ['📱', 'phone tablet screen time'], ['💻', 'computer laptop school'], ['🎮', 'video game controller screen'],
  ['📺', 'tv television screen'], ['🕹️', 'game joystick'], ['🖍️', 'crayon color draw art'], ['✏️', 'pencil homework write'], ['📝', 'write homework worksheet'],
  ['📓', 'notebook journal'], ['📒', 'notebook school'], ['📏', 'ruler math'], ['➕', 'math plus add'], ['🔤', 'letters spelling abc'],
  ['🔢', 'numbers math count'], ['🧮', 'abacus math count'], ['🎨', 'paint art craft'], ['✂️', 'scissors craft cut'], ['🧩', 'puzzle game'],
  ['🎲', 'dice game board'], ['🪀', 'yo-yo toy'], ['🪁', 'kite outside'], ['🧸', 'teddy bear toys'], ['🪆', 'doll toys'],
  ['🚂', 'train toys'], ['🚗', 'car toys'], ['🦖', 'dinosaur toys'], ['🎸', 'guitar music practice'], ['🥁', 'drum music'],
  ['🎻', 'violin music practice'], ['🎺', 'trumpet music'], ['🎤', 'sing microphone music'], ['🩰', 'ballet dance'], ['💃', 'dance'],
  ['⚽', 'soccer ball sports practice'], ['🏀', 'basketball sports'], ['⚾', 'baseball sports'], ['🏈', 'football sports'], ['🎾', 'tennis sports'],
  ['🏊', 'swim swimming pool'], ['🚴', 'bike ride cycling'], ['🛴', 'scooter ride'], ['🛹', 'skateboard'], ['🤸', 'exercise gymnastics stretch'],
  ['🧘', 'calm breathe yoga relax'], ['🏃', 'run exercise outside play'], ['🌳', 'outside tree play'], ['🍂', 'leaves rake fall yard'], ['❄️', 'snow shovel winter'],
  ['⛄', 'snowman winter play'], ['🌷', 'flowers garden'], ['🌱', 'plant garden seeds water'], ['🪴', 'plant water'], ['🚿', 'water hose garden'],
  ['🐕', 'dog pet walk'], ['🐈', 'cat pet litter'], ['🐟', 'fish feed tank pet'], ['🐹', 'hamster pet cage'], ['🐰', 'bunny rabbit pet'],
  ['🐦', 'bird feed pet'], ['🐢', 'turtle pet'], ['🦴', 'bone dog treat feed'], ['🥩', 'food meat feed'], ['💩', 'poop scoop dog yard litter'],
  ['🚙', 'car clean'], ['🧳', 'suitcase pack trip'], ['🎁', 'gift present'], ['💌', 'card letter thank you note'], ['✉️', 'mail letter'],
  ['📬', 'mail mailbox get mail'], ['📰', 'newspaper'], ['🗓️', 'calendar plan'], ['✅', 'check done finish'], ['🏆', 'trophy win reward'],
  ['💰', 'money allowance save'], ['🐷', 'piggy bank save money'], ['❤️', 'love kind heart'], ['🤝', 'help share teamwork'], ['🙋', 'help raise hand'],
  ['🗣️', 'talk speak share'], ['🤫', 'quiet calm'], ['😊', 'happy kind smile'], ['🙌', 'great job celebrate'], ['🧠', 'think learn brain'],
  ['🩹', 'bandage first aid'], ['🌡️', 'thermometer medicine sick'], ['😷', 'mask sick'], ['🧑‍⚕️', 'doctor'], ['👓', 'glasses'],
  ['🚌', 'bus school ride'], ['🏫', 'school'], ['🎓', 'graduation learn study'], ['🔬', 'science study'], ['🌎', 'world earth geography'],
];

export function searchPictures(q) {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const seen = new Set();
  return LIBRARY.filter(([e, k]) => {
    if (seen.has(e)) return false;
    const hit = !words.length || words.every((w) => k.split(' ').some((kw) => kw.startsWith(w)));
    if (hit) seen.add(e);
    return hit;
  });
}

// Shrinks a photo to fit 256px and returns it as a JPEG data URL (small enough to keep with the chore).
function resizeImage(file, size = 256) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, size / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(img.src);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => reject(new Error('That file could not be read as a picture.'));
    img.src = URL.createObjectURL(file);
  });
}

// Shows a chore's picture: its photo if it has one, otherwise the emoji at the start of its name.
export function ChorePic({ chore, className = '', fallback = '' }) {
  if (chore.image) return <img className={`chore-photo ${className}`} src={chore.image} alt="" draggable={false} />;
  const { picture } = splitPicture(chore.name);
  return picture || fallback ? <span className={className}>{safeEmoji(picture || fallback)}</span> : null;
}

// Puts `emoji` at the start of a chore name in place of any picture already there.
export const withPicture = (name, emoji) => `${emoji} ${splitPicture(name).picture ? splitPicture(name).label : name.trim()}`.trimEnd();

export function PicturePicker({ name, image, onChange }) {
  const [tab, setTab] = useState('common'); // 'common' | 'search'
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const fileRef = useRef(null);
  const { picture } = splitPicture(name);

  const pickEmoji = (emoji, suggestedName) => onChange({ name: name.trim() ? withPicture(name, emoji) : `${emoji} ${suggestedName}`, image: undefined });
  async function upload(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setError('');
      onChange({ image: await resizeImage(file) });
    } catch (err) {
      setError(err.message);
    }
  }
  const clear = () => onChange({ name: splitPicture(name).picture ? splitPicture(name).label : name, image: undefined });

  return (
    <div className="picture-picker">
      <div className="picture-head">
        <span className="hint">Picture</span>
        <span className="picture-current" aria-label="Current picture">
          {image ? <img src={image} alt="" /> : picture || <span className="muted">none</span>}
        </span>
        <div className="segmented" role="group" aria-label="Pick a picture">
          <button type="button" className={tab === 'common' ? 'active' : ''} onClick={() => setTab('common')}>Common chores</button>
          <button type="button" className={tab === 'search' ? 'active' : ''} onClick={() => setTab('search')}>🔍 Search</button>
        </div>
        <button type="button" className="btn" onClick={() => fileRef.current?.click()}>📷 Upload photo</button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={upload} />
        {(image || picture) && <button type="button" className="link-btn" onClick={clear}>Remove</button>}
      </div>
      {error && <p className="error-text">{error}</p>}
      {tab === 'common' ? (
        <div className="picture-grid common">
          {COMMON_CHORES.map(([emoji, label]) => (
            <button key={label} type="button" className={!image && picture === emoji ? 'on' : ''} onClick={() => pickEmoji(emoji, label)} title={label}>
              <span className="pic">{emoji}</span><span className="lbl">{label}</span>
            </button>
          ))}
        </div>
      ) : (
        <>
          <input className="picture-search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search pictures: teeth, dog, laundry, piano…" aria-label="Search pictures" />
          <div className="picture-grid">
            {searchPictures(q).map(([emoji, words]) => (
              <button key={emoji} type="button" className={!image && picture === emoji ? 'on' : ''} title={words}
                onClick={() => pickEmoji(emoji, words.split(' ')[0].replace(/^./, (c) => c.toUpperCase()))}>
                <span className="pic">{emoji}</span>
              </button>
            ))}
            {searchPictures(q).length === 0 && <p className="hint">No pictures match. Try a simpler word, or upload a photo.</p>}
          </div>
        </>
      )}
    </div>
  );
}

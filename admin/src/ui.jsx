import { useState } from 'react';
import { api } from './api.js';

/** Whole-rupee or quantity box. An empty box gives ''. */
export const Num = ({ label, value, onChange, ...rest }) => (
  <label>{label}<input type="number" inputMode="numeric" min="0" step="1" value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} {...rest} /></label>
);

/** Phone photos are large, so they are made smaller before upload. */
async function shrink(file) {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    if (k === 1 && file.size < 600000) return file;
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const small = await new Promise((r) => c.toBlob(r, file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp', 0.85));
    return small && small.size < file.size ? small : file;
  } catch { return file; }
}

/** Makes a photo smaller, sends it and returns its address. */
async function upload(file) {
  const body = new FormData();
  body.append('image', await shrink(file));
  return (await api('/upload', { method: 'POST', body })).image;
}

/** Several photos, the first being the cover. `onChange` is given a function from the old list to the new one. */
export function Photos({ photos, onChange, onBusy, max = 30 }) {
  const [state, setState] = useState('');
  const pick = async (e) => {
    const chosen = [...e.target.files], files = chosen.slice(0, max - photos.length);
    e.target.value = '';
    if (!files.length) return;
    onBusy(true);
    const failed = [];
    for (const [i, file] of files.entries()) {
      setState(`Uploading ${i + 1} of ${files.length}…`);
      try { const image = await upload(file); onChange((list) => [...list, image]); } catch (err) { failed.push(`${file.name}: ${err.message}`); }
    }
    onBusy(false);
    setState([failed.length < files.length && 'Uploaded. Save to keep them.', ...failed, chosen.length > files.length && `A job can have up to ${max} photos, so some were left out.`].filter(Boolean).join(' '));
  };
  return (
    <div className="full photos">
      {photos.length > 0 && <ul>{photos.map((src, i) => (
        <li key={src}><img src={src} alt={`Photo ${i + 1}`} />
          {i === 0 ? <span>Cover photo</span> : <button type="button" className="plain" aria-label={`Use photo ${i + 1} as the cover`} onClick={() => onChange((list) => [src, ...list.filter((x) => x !== src)])}>Make cover</button>}
          <button type="button" className="plain" aria-label={`Remove photo ${i + 1}`} onClick={() => onChange((list) => list.filter((x) => x !== src))}>Remove</button></li>
      ))}</ul>}
      {photos.length < max && <label>Add photos. You can choose several at once.<input id="photos" type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={pick} /></label>}
      <span role="status">{state}</span>
    </div>
  );
}

export function Photo({ image, onChange }) {
  const [state, setState] = useState('');
  const pick = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setState('Uploading…');
    try {
      onChange(await upload(file));
      setState('Uploaded. Save to keep it.');
    } catch (err) { setState(err.message); }
  };
  return (
    <div className="full photo">
      {image && <img src={image} alt="Current" />}
      <label>{image ? 'Change photo' : 'Add a photo'}<input id="photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} /></label>
      {image && <button type="button" className="plain" onClick={() => onChange('')}>Remove photo</button>}
      <span role="status">{state}</span>
    </div>
  );
}
export const Tags = ({ p }) => <span className="tags">{p.rentPerDay != null && <i>Rent</i>}{p.buyPrice != null && <i className="sale">Sale</i>}</span>;

const STOCK = { mala: 'mala-bulb-warm', serial: 'serial-set-warm', mh: 'mh-lamp-400w', accessory: 'extension-cable-20m', led: 'led-bulb-9w', electronics: 'extension-board-4' };
/** The photo the shop shows for this kind until one is uploaded. */
export const stock = (kind) => `/renders/${STOCK[kind] || STOCK.electronics}.webp`;

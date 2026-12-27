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

export function Photo({ image, onChange }) {
  const [state, setState] = useState('');
  const pick = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setState('Uploading…');
    try {
      const body = new FormData();
      body.append('image', await shrink(file));
      onChange((await api('/upload', { method: 'POST', body })).image);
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

import { useEffect, useState } from 'react';
import { api } from './api.js';
import { Photos } from './ui.jsx';

const KINDS = { house: 'House', function: 'Function', other: 'Shop or other place' };
const BLANK = { title: '', kind: 'house', place: '', photos: [], published: false };
const count = (n) => `${n} ${n === 1 ? 'photo' : 'photos'}`;

export default function Works() {
  const [list, setList] = useState(null);
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState('');
  const load = () => api('/works').then(setList, (e) => setError(e.message));
  useEffect(() => { load(); }, []);
  if (edit) return <Form start={edit} onClose={() => { setEdit(null); load(); }} />;
  return (
    <>
      <div className="head"><h1>Our work</h1><button onClick={() => setEdit(BLANK)}>Add a job</button></div>
      {error && <p className="bad" role="alert">{error}</p>}
      {list?.length === 0 && <p className="empty">No jobs yet. Add photos of the houses and functions you have lit. They appear on the shop's home page and its Our work page.</p>}
      <ul className="products posts">{list?.map((w) => (
        <li key={w._id}><button onClick={() => setEdit(w)}>
          {w.photos[0] ? <img src={w.photos[0]} alt="" /> : <span className="noimg" />}
          <span><b>{w.title}</b><small>{[KINDS[w.kind], w.place, count(w.photos.length)].filter(Boolean).join(', ')}</small></span>
          <span className={`tag ${w.published ? 'live' : ''}`}>{w.published ? 'On the website' : 'Hidden'}</span>
        </button></li>
      ))}</ul>
    </>
  );
}

function Form({ start, onClose }) {
  const [w, setW] = useState(start);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const set = (patch) => setW((x) => ({ ...x, ...patch }));
  const act = async (fn) => { setBusy(true); setError(''); try { await fn(); onClose(); } catch (e) { setError(e.message); setBusy(false); } };
  const save = (published) => act(() => api('/works' + (w._id ? `/${w._id}` : ''), { method: w._id ? 'PATCH' : 'POST', body: { title: w.title, kind: w.kind, place: w.place, photos: w.photos, published } }));
  const wait = busy || uploading;
  return (
    <form className="edit" onSubmit={(e) => { e.preventDefault(); save(true); }}>
      <h1>{w._id ? 'Edit job' : 'Add a job'}</h1>
      <section>
        <label className="full">Name of the job<input id="title" required minLength={3} maxLength={100} placeholder="House warming with serial bulbs" value={w.title} onChange={(e) => set({ title: e.target.value })} /></label>
        <label>Type<select id="kind" value={w.kind} onChange={(e) => set({ kind: e.target.value })}>{Object.entries(KINDS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label>Town or area (optional)<input id="place" maxLength={80} value={w.place} onChange={(e) => set({ place: e.target.value })} /></label>
        <p className="full hint">Ask the family before showing their home, and leave out names and house addresses.</p>
      </section>
      <section>
        <h2>Photos</h2>
        <Photos photos={w.photos} onChange={(fn) => setW((x) => ({ ...x, photos: fn(x.photos) }))} onBusy={setUploading} />
      </section>
      {error && <p className="bad" role="alert">{error}</p>}
      <div className="actions">
        <button disabled={wait}>{w.published ? 'Save changes' : 'Show on the website'}</button>
        <button type="button" className="second" disabled={wait || w.title.trim().length < 3} onClick={() => save(false)}>{w.published ? 'Take off the website' : 'Save without showing'}</button>
        <button type="button" className="plain" onClick={onClose}>Back without saving</button>
        {w._id && <button type="button" className="plain" disabled={wait} onClick={() => confirm(`Delete "${start.title}" and its photos?`) && act(() => api(`/works/${w._id}`, { method: 'DELETE' }))}>Delete job</button>}
      </div>
    </form>
  );
}

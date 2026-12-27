import { useEffect, useState } from 'react';
import { api } from './api.js';
import { Photo, stock } from './ui.jsx';

const DRAWINGS = { mala: 'Mala bulbs', serial: 'Serial lamps', mh: 'MH floodlight', accessory: 'Cable reel', led: 'LED bulb', electronics: 'Extension board' };
const BLANK = { name: '', line: '', drawing: 'electronics', image: '', onHome: true };

export default function Categories() {
  const [list, setList] = useState(null);
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState('');
  const load = () => fetch('/api/categories').then((r) => r.json()).then(setList, () => setError('Could not load categories.'));
  useEffect(() => { load(); }, []);
  const act = async (fn) => { setError(''); try { await fn(); setEdit(null); load(); } catch (e) { setError(e.message); } };
  if (!edit) return (
    <>
      <a className="back" href="#products">Back to products</a>
      <div className="head"><h1>Categories</h1><button onClick={() => setEdit(BLANK)}>Add category</button></div>
      {error && <p className="bad" role="alert">{error}</p>}
      <ul className="products cats">{list?.map((c) => <li key={c._id}><button onClick={() => setEdit(c)}><img src={c.image || stock(c.drawing)} alt="" /><span><b>{c.name}</b><small>{c.line}</small></span><span><small>{c.onHome ? 'On home page' : 'Not on home page'}</small></span></button></li>)}</ul>
    </>
  );
  const set = (patch) => setEdit({ ...edit, ...patch });
  const save = (e) => {
    e.preventDefault();
    const { name, line, drawing, image, onHome } = edit;
    act(() => api('/categories' + (edit._id ? `/${edit._id}` : ''), { method: edit._id ? 'PATCH' : 'POST', body: { name, line, drawing, image, onHome } }));
  };
  return (
    <form className="edit" onSubmit={save}>
      <h1>{edit._id ? 'Edit category' : 'Add category'}</h1>
      <section>
        <label>Name<input id="name" required minLength={2} maxLength={60} value={edit.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <label>Stock photo, used until you add your own<select id="drawing" value={edit.drawing} onChange={(e) => set({ drawing: e.target.value })}>{Object.entries(DRAWINGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="full">Short description<input id="line" maxLength={200} value={edit.line} onChange={(e) => set({ line: e.target.value })} /></label>
        {!edit.image && <img className="stock" src={stock(edit.drawing)} alt="" />}
        <Photo image={edit.image} onChange={(image) => setEdit((x) => ({ ...x, image }))} />
        <label className="check full"><input id="onHome" type="checkbox" checked={edit.onHome} onChange={(e) => set({ onHome: e.target.checked })} />Show on the home page</label>
      </section>
      {error && <p className="bad" role="alert">{error}</p>}
      <div className="actions"><button>Save category</button><button type="button" className="plain" onClick={() => setEdit(null)}>Back without saving</button>
        {edit._id && <button type="button" className="plain" onClick={() => confirm(`Delete the category ${edit.name}?`) && act(() => api(`/categories/${edit._id}`, { method: 'DELETE' }))}>Delete category</button>}</div>
    </form>
  );
}

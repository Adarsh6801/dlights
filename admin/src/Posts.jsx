import { useEffect, useState } from 'react';
import { api } from './api.js';
import { Photo } from './ui.jsx';

const BLANK = { title: '', summary: '', body: '', image: '', published: false };
const day = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function Posts() {
  const [list, setList] = useState(null);
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState('');
  const load = () => api('/posts').then(setList, (e) => setError(e.message));
  useEffect(() => { load(); }, []);
  if (edit) return <Form start={edit} onClose={() => { setEdit(null); load(); }} />;
  return (
    <>
      <div className="head"><h1>Blog</h1><button onClick={() => setEdit(BLANK)}>Write a post</button></div>
      {error && <p className="bad" role="alert">{error}</p>}
      {list?.length === 0 && <p className="empty">No posts yet. Posts you publish appear on the shop's blog and home page.</p>}
      <ul className="products posts">{list?.map((p) => (
        <li key={p._id}><button onClick={() => setEdit(p)}>
          {p.image ? <img src={p.image} alt="" /> : <span className="noimg" />}
          <span><b>{p.title}</b><small>{p.summary}</small></span>
          <span className={`tag ${p.published ? 'live' : ''}`}>{p.published ? `Published ${day(p.publishedAt)}` : 'Draft'}</span>
        </button></li>
      ))}</ul>
    </>
  );
}

function Form({ start, onClose }) {
  const [p, setP] = useState(start);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (patch) => setP((x) => ({ ...x, ...patch }));
  const act = async (fn) => { setBusy(true); setError(''); try { await fn(); onClose(); } catch (e) { setError(e.message); setBusy(false); } };
  const save = (published) => act(() => api('/posts' + (p._id ? `/${p._id}` : ''), { method: p._id ? 'PATCH' : 'POST', body: { title: p.title, summary: p.summary, body: p.body, image: p.image, published } }));
  return (
    <form className="edit" onSubmit={(e) => { e.preventDefault(); save(true); }}>
      <h1>{p._id ? 'Edit post' : 'Write a post'}</h1>
      <section>
        <label className="full">Title<input id="title" required minLength={3} maxLength={140} value={p.title} onChange={(e) => set({ title: e.target.value })} /></label>
        <label className="full">Short summary, shown in the list<input id="summary" maxLength={300} value={p.summary} onChange={(e) => set({ summary: e.target.value })} /></label>
        <Photo image={p.image} onChange={(image) => set({ image })} />
        <label className="full">Post<textarea id="body" rows={14} maxLength={30000} value={p.body} onChange={(e) => set({ body: e.target.value })} /></label>
        <p className="full hint">Leave an empty line between paragraphs. Start a line with <code>## </code> for a heading or <code>- </code> for a list, and write <code>**words**</code> for bold.</p>
      </section>
      {error && <p className="bad" role="alert">{error}</p>}
      <div className="actions">
        <button disabled={busy}>{p.published ? 'Save changes' : 'Publish'}</button>
        <button type="button" className="second" disabled={busy || p.title.trim().length < 3} onClick={() => save(false)}>{p.published ? 'Take off the website' : 'Save as draft'}</button>
        <button type="button" className="plain" onClick={onClose}>Back without saving</button>
        {p._id && <button type="button" className="plain" disabled={busy} onClick={() => confirm(`Delete the post "${start.title}"?`) && act(() => api(`/posts/${p._id}`, { method: 'DELETE' }))}>Delete post</button>}
      </div>
    </form>
  );
}

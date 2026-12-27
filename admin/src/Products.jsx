import { useEffect, useState } from 'react';
import { api, rentText, rupees } from './api.js';
import { Num, Photo, Tags, stock } from './ui.jsx';

const BLANK = { name: '', category: '', description: '', specs: [], image: '', buyPrice: null, rentPerDay: null, rentPacks: [], deposit: 0, saleStock: 0, rentStock: 0, featured: false, active: true };

export default function Products() {
  const [list, setList] = useState(null);
  const [kinds, setKinds] = useState([]);
  const [show, setShow] = useState('');
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState('');
  const load = () => {
    api('/products').then(setList, (e) => setError(e.message));
    fetch('/api/categories').then((r) => r.json()).then(setKinds, () => setError('Could not load categories.'));
  };
  useEffect(() => { load(); }, []);
  if (edit) return <Form start={edit} kinds={kinds} onClose={() => { setEdit(null); load(); }} />;
  return (
    <>
      <div className="head"><h1>Products</h1><div className="actions"><a className="button second" href="#categories">Categories</a><button onClick={() => setEdit(BLANK)}>Add product</button></div></div>
      <div className="chips">{[['', 'All'], ['rentPerDay', 'For rent'], ['buyPrice', 'For sale']].map(([k, n]) => <button key={k} aria-pressed={show === k} onClick={() => setShow(k)}>{n}</button>)}</div>
      {error && <p className="bad" role="alert">{error}</p>}
      <ul className="products">{list?.filter((p) => !show || p[show] != null).map((p) => (
        <li key={p._id}><button onClick={() => setEdit(p)} className={p.active ? '' : 'off'}>
          <img src={p.image || stock(kinds.find((k) => k.slug === p.category)?.drawing)} alt="" />
          <span><b>{p.name}</b><Tags p={p} /><small>{kinds.find((k) => k.slug === p.category)?.name}{!p.active && ', hidden from shop'}</small></span>
          <span>{p.rentPerDay == null ? 'Not for rent' : rentText(p)}<small>{p.rentPerDay != null && `${p.rentStock} to rent`}</small></span>
          <span>{p.buyPrice == null ? 'Not for sale' : rupees(p.buyPrice)}<small className={p.buyPrice != null && p.saleStock < 3 ? 'bad' : ''}>{p.buyPrice != null && `${p.saleStock} left to sell`}</small></span>
        </button></li>
      ))}</ul>
    </>
  );
}

function Form({ start, kinds, onClose }) {
  const [p, setP] = useState(start);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (patch) => setP((x) => ({ ...x, ...patch }));
  const num = (key, label) => <label>{label}<input id={key} type="number" inputMode="numeric" min="0" step="1" required value={p[key] ?? ''} onChange={(e) => set({ [key]: e.target.value === '' ? '' : Number(e.target.value) })} /></label>;
  const work = async (fn) => { setBusy(true); setError(''); try { await fn(); } catch (e) { setError(e.message); } setBusy(false); };

  const save = (e) => {
    e.preventDefault();
    if (p.rentPerDay == null && p.buyPrice == null) { setError('Tick Rent, Sale or both.'); return; }
    work(async () => {
      const body = Object.fromEntries(Object.keys(BLANK).map((k) => [k, p[k]]));
      // sale stock moves while orders come in, so it is only sent when edited here
      if (p._id && p.saleStock === start.saleStock) delete body.saleStock;
      await api('/products' + (p._id ? `/${p._id}` : ''), { method: p._id ? 'PATCH' : 'POST', body });
      onClose();
    });
  };
  const packs = p.rentPacks || [];
  const pack = (n, patch) => set({ rentPacks: packs.map((k, i) => (i === n ? { ...k, ...patch } : k)) });
  const spec = (n, patch) => set({ specs: p.specs.map((s, i) => (i === n ? { ...s, ...patch } : s)) });
  return (
    <form className="edit" onSubmit={save}>
      <h1>{p._id ? 'Edit product' : 'Add product'}</h1>
      <section>
        <label>Name<input id="name" required minLength={2} maxLength={120} value={p.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <label>Category<select id="category" required value={p.category} onChange={(e) => set({ category: e.target.value })}><option value="" disabled>Choose a category</option>{kinds.map((k) => <option key={k.slug} value={k.slug}>{k.name}</option>)}</select></label>
        <label className="full">Description<textarea id="description" rows={3} maxLength={2000} value={p.description} onChange={(e) => set({ description: e.target.value })} /></label>
      </section>
      <section>
        <h2>Photo</h2>
        <Photo image={p.image} onChange={(image) => set({ image })} />
        {!p.image && <p className="full hint">Until you add one, the shop shows the stock photo of its category.</p>}
      </section>
      <section>
        <h2>Rent</h2>
        <label className="check full"><input id="can-rent" type="checkbox" checked={p.rentPerDay != null} onChange={(e) => set({ rentPerDay: e.target.checked ? 0 : null })} />Tag: Rent. Customers can rent this</label>
        {p.rentPerDay != null && <>{num('rentPerDay', 'Rent for one day (₹)')}{num('deposit', 'Refundable deposit each (₹)')}{num('rentStock', 'Quantity for rent')}
          <h3 className="full">Set prices for more days</h3>
          <p className="full hint">For example ₹20 for 3 days. The customer is charged the cheapest mix for their days. If you never rent for a single day, put 0 in Rent for one day.</p>
          {packs.map((k, i) => <div className="full pack" key={i}><Num label="Days" min="2" max="60" required value={k.days} onChange={(days) => pack(i, { days })} /><Num label="Rent for all those days (₹)" min="1" required value={k.price} onChange={(price) => pack(i, { price })} />
            <button type="button" className="plain" onClick={() => set({ rentPacks: packs.filter((_, j) => j !== i) })}>Remove</button></div>)}
          {packs.length < 6 && <button type="button" className="plain" onClick={() => set({ rentPacks: [...packs, { days: packs.length ? '' : 3, price: '' }] })}>Add a set price</button>}</>}
      </section>
      <section>
        <h2>Sale</h2>
        <label className="check full"><input id="can-buy" type="checkbox" checked={p.buyPrice != null} onChange={(e) => set({ buyPrice: e.target.checked ? 0 : null })} />Tag: Sale. Customers can buy this</label>
        {p.buyPrice != null && <>{num('buyPrice', 'Price each (₹)')}{num('saleStock', 'Quantity for sale')}</>}
      </section>
      <section>
        <h2>Details</h2>
        {p.specs.map((s, i) => <div className="spec full" key={i}>
          <input aria-label="Detail name" placeholder="Length" required value={s.label} onChange={(e) => spec(i, { label: e.target.value })} />
          <input aria-label="Detail value" placeholder="10 m" required value={s.value} onChange={(e) => spec(i, { value: e.target.value })} />
          <button type="button" className="plain" onClick={() => set({ specs: p.specs.filter((_, j) => j !== i) })}>Remove</button></div>)}
        <button type="button" className="plain" onClick={() => set({ specs: [...p.specs, { label: '', value: '' }] })}>Add a detail</button>
      </section>
      <section>
        <label className="check"><input id="active" type="checkbox" checked={p.active} onChange={(e) => set({ active: e.target.checked })} />Show in the shop</label>
        <label className="check"><input id="featured" type="checkbox" checked={p.featured} onChange={(e) => set({ featured: e.target.checked })} />Show on the home page</label>
      </section>
      {error && <p className="bad" role="alert">{error}</p>}
      <div className="actions"><button disabled={busy}>{busy ? 'Saving…' : 'Save product'}</button><button type="button" className="plain" onClick={onClose}>Back without saving</button></div>
    </form>
  );
}

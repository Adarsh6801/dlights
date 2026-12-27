import { useEffect, useState } from 'react';
import { api, rupees } from './api.js';
import { Num } from './ui.jsx';

export default function Customers() {
  const [list, setList] = useState(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const [error, setError] = useState('');
  const load = () => api('/customers').then(setList, (e) => setError(e.message));
  useEffect(() => { load(); }, []);
  if (open) return <Customer c={open} onClose={() => { setOpen(null); load(); }} />;
  const words = q.trim().toLowerCase();
  const found = list?.filter((c) => [c.name, c.company, c.email, c.phone].join(' ').toLowerCase().includes(words));
  return (
    <>
      <h1>Customers</h1>
      <label>Search by name, phone or email<input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {error && <p className="bad" role="alert">{error}</p>}
      {found?.length === 0 && <p className="empty">{words ? 'No customer matches.' : 'Customers appear here when they register on the shop, or when you add them with a new order.'}</p>}
      <ul className="rows">{found?.map((c) => <li key={c._id}><button onClick={() => setOpen(c)}><span><b>{c.company || c.name}</b><small>{c.company ? c.name : 'Individual'}</small></span><span>{c.phone}<small>{c.prices.length ? 'Has special prices' : c.email}</small></span></button></li>)}</ul>
    </>
  );
}

function Customer({ c, onClose }) {
  const [products, setProducts] = useState([]);
  const [prices, setPrices] = useState(() => Object.fromEntries(c.prices.map((p) => [p.product, p])));
  const [note, setNote] = useState('');
  const [pass, setPass] = useState('');
  useEffect(() => { api('/products').then(setProducts, (e) => setNote(e.message)); }, []);
  const set = (p, field, v) => setPrices((x) => ({ ...x, [p._id]: { ...x[p._id], [field]: v === '' ? null : v } }));
  const savePrices = async (e) => {
    e.preventDefault();
    const body = Object.entries(prices).map(([product, p]) => ({ product, buyPrice: p.buyPrice ?? null, rentPerDay: p.rentPerDay ?? null }));
    try { await api(`/customers/${c._id}/prices`, { method: 'PUT', body }); setNote('Prices saved.'); } catch (err) { setNote(err.message); }
  };
  const newPassword = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    try { await api(`/customers/${c._id}/password`, { method: 'POST', body: Object.fromEntries(new FormData(form)) }); form.reset(); setPass('New password set. Tell the customer.'); } catch (err) { setPass(err.message); }
  };
  return (
    <div className="edit">
      <button type="button" className="plain back" onClick={onClose}>Back to customers</button>
      <h1>{c.company || c.name}</h1>
      <div className="facts">
        {c.company && <p>Contact: {c.name}</p>}
        <p><a href={`tel:+91${c.phone}`}>{c.phone}</a></p>{c.email && <p><a href={`mailto:${c.email}`}>{c.email}</a></p>}
        {c.address && <p>{c.address} {c.pincode}</p>}
        {c.document?.type && <p>{c.document.type}: <a href={`/api/admin/customers/${c._id}/document`} target="_blank" rel="noreferrer">open document</a></p>}
      </div>
      <form onSubmit={savePrices}><section>
        <h2>Special prices</h2><p className="full">Used whenever this customer orders. Leave a box empty for the usual price. Set prices for more days still apply when they are cheaper.</p>
        {products.map((p) => <fieldset key={p._id} className="full pricerow"><legend>{p.name}</legend>
          {p.rentPerDay != null && <Num label="Rent for one day (₹)" placeholder={rupees(p.rentPerDay)} value={prices[p._id]?.rentPerDay} onChange={(v) => set(p, 'rentPerDay', v)} />}
          {p.buyPrice != null && <Num label="Sale price (₹)" placeholder={rupees(p.buyPrice)} value={prices[p._id]?.buyPrice} onChange={(v) => set(p, 'buyPrice', v)} />}</fieldset>)}
        <div className="actions full"><button>Save prices</button><span role="status">{note}</span></div>
      </section></form>
      {c.email && <form onSubmit={newPassword}><section>
        <h2>Website password</h2><p className="full hint">Set one if they forgot theirs, or to let a customer you added sign in with their email.</p>
        <label>New password for this customer<input id="new-pass" name="password" autoComplete="off" minLength={8} maxLength={72} required /></label>
        <div className="actions full"><button>Set password</button><span role="status">{pass}</span></div>
      </section></form>}
    </div>
  );
}

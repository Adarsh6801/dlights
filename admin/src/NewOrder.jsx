import { useEffect, useMemo, useState } from 'react';
import { api, rupees } from './api.js';
import { Num } from './ui.jsx';

const LINE = { key: '', qty: 1, price: '' };
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

export default function NewOrder() {
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [account, setAccount] = useState('');
  const [who, setWho] = useState({ name: '', phone: '', address: '', pincode: '', note: '' });
  const [lines, setLines] = useState([LINE]);
  const [way, setWay] = useState('pickup');
  const [dates, setDates] = useState({ rentFrom: today(), rentTo: today() });
  const [discount, setDiscount] = useState('');
  const [courier, setCourier] = useState('');
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { Promise.all([api('/products'), api('/customers')]).then(([p, c]) => { setProducts(p); setCustomers(c); }, (e) => setError(e.message)); }, []);

  const renting = lines.some((l) => l.key.endsWith(':rent'));
  const body = useMemo(() => ({
    items: lines.filter((l) => l.key).map((l) => { const [product, mode] = l.key.split(':'); return { product, mode, qty: l.qty || 1, price: l.price === '' ? null : l.price }; }),
    fulfilment: way, account: account || null, discount: discount || 0, courierFee: courier === '' ? null : courier,
    ...(renting && dates.rentFrom && dates.rentTo && dates),
  }), [lines, way, account, discount, courier, renting, dates]);
  useEffect(() => {
    setQuote(null);
    if (!body.items.length) return;
    let live = true;
    const t = setTimeout(() => api('/orders/quote', { method: 'POST', body }).then((q) => { if (live) { setQuote(q); setError(''); } }, (e) => live && setError(e.message)), 300);
    return () => { live = false; clearTimeout(t); };
  }, [body]);

  const setLine = (n, patch) => setLines(lines.map((l, i) => (i === n ? { ...l, ...patch } : l)));
  const choose = (id) => {
    setAccount(id);
    const c = customers.find((x) => x._id === id);
    setWho({ ...who, name: c?.name || '', phone: c?.phone || '' });
  };
  const usual = (key) => { const [product, mode] = key.split(':'); return quote?.lines.find((l) => l.product === product && l.mode === mode)?.price; };
  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await api('/orders', { method: 'POST', body: { ...body, customer: who, expectedTotal: quote.total } }); location.hash = 'orders'; }
    catch (err) { setError(err.message); setBusy(false); }
  };
  const field = (k, label, extra) => <label className={extra?.wide ? 'full' : ''}>{label}<input id={k} value={who[k]} onChange={(e) => setWho({ ...who, [k]: e.target.value })} required={!extra?.optional} type={extra?.type} inputMode={extra?.mode} maxLength={extra?.max || 80} /></label>;
  const options = (mode, price) => products.filter((p) => p[price] != null).map((p) => <option key={p._id} value={`${p._id}:${mode}`}>{p.name}, {rupees(p[price])}{mode === 'rent' ? ' a day' : ''}</option>);

  return (
    <form className="edit" onSubmit={save}>
      <h1>New order</h1>
      <section>
        <h2>Customer</h2>
        <label className="full">Registered customer<select id="account" value={account} onChange={(e) => choose(e.target.value)}><option value="">Walk-in or phone customer</option>{customers.map((c) => <option key={c._id} value={c._id}>{c.company ? `${c.company} (${c.name})` : c.name}, {c.phone}</option>)}</select></label>
        {field('name', 'Name')}{field('phone', 'Mobile number', { type: 'tel', max: 18 })}
      </section>
      <section>
        <h2>Items</h2>
        {lines.map((l, n) => <div className="full line" key={n}>
          <label className="full">Product<select value={l.key} required onChange={(e) => setLine(n, { key: e.target.value, price: '' })}><option value="" disabled>Choose a product</option>
            <optgroup label="For rent">{options('rent', 'rentPerDay')}</optgroup><optgroup label="For sale">{options('buy', 'buyPrice')}</optgroup></select></label>
          <Num label="Quantity" min="1" max="500" required value={l.qty} onChange={(qty) => setLine(n, { qty })} />
          <Num label={l.key.endsWith(':rent') ? 'Price per day (₹)' : 'Price each (₹)'} placeholder={l.key ? rupees(usual(l.key)) : ''} value={l.price} onChange={(price) => setLine(n, { price })} />
          {lines.length > 1 && <button type="button" className="plain" onClick={() => setLines(lines.filter((_, i) => i !== n))}>Remove</button>}
        </div>)}
        <button type="button" className="plain" onClick={() => setLines([...lines, LINE])}>Add another product</button>
        {renting && <><label>First day<input id="rentFrom" type="date" required value={dates.rentFrom} onChange={(e) => setDates({ rentFrom: e.target.value, rentTo: dates.rentTo < e.target.value ? e.target.value : dates.rentTo })} /></label>
          <label>Return day<input id="rentTo" type="date" required min={dates.rentFrom} value={dates.rentTo} onChange={(e) => setDates({ ...dates, rentTo: e.target.value })} /></label></>}
      </section>
      <section>
        <h2>Pickup or courier</h2>
        <div className="full chips">{[['pickup', 'Shop pickup'], ['courier', 'Courier']].map(([k, n]) => <button type="button" key={k} aria-pressed={way === k} onClick={() => setWay(k)}>{n}</button>)}</div>
        {way === 'courier' && <>{field('address', 'Delivery address', { wide: true, max: 400 })}{field('pincode', 'PIN code', { mode: 'numeric', max: 6 })}<Num label="Courier charge (₹)" placeholder="Usual charge" value={courier} onChange={setCourier} /></>}
        <Num label="Discount (₹)" placeholder="0" value={discount} onChange={setDiscount} />
        {field('note', 'Note', { optional: true, max: 500 })}
      </section>
      {quote && <div className="sumbox"><p>Items {rupees(quote.subtotal)}{quote.discount > 0 && `, discount ${rupees(quote.discount)}`}{quote.depositTotal > 0 && `, deposit ${rupees(quote.depositTotal)}`}{quote.courierFee > 0 && `, courier ${rupees(quote.courierFee)}`}</p><b>{rupees(quote.total)}</b></div>}
      {[error, ...(quote?.problems.map((p) => p.message) || [])].filter(Boolean).map((m) => <p key={m} className="bad" role="alert">{m}</p>)}
      <div className="actions"><button disabled={busy || !quote || quote.problems.length > 0}>{busy ? 'Saving…' : 'Save order'}</button><a href="#orders">Back to orders</a></div>
    </form>
  );
}

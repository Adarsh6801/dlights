import { useEffect, useMemo, useState } from 'react';
import { api, rentText, rupees, today } from './api.js';
import { Num } from './ui.jsx';

const LINE = { key: '', qty: 1, price: '' };
const NOBODY = { name: '', phone: '', address: '', pincode: '' };
const Choice = ({ label, value, options, onChange }) => <div className="full chips" role="group" aria-label={label}>{options.map(([k, n]) => <button type="button" key={k} aria-pressed={value === k} onClick={() => value !== k && onChange(k)}>{n}</button>)}</div>;

export default function NewOrder() {
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [known, setKnown] = useState('new');
  const [account, setAccount] = useState('');
  const [who, setWho] = useState({ ...NOBODY, note: '' });
  const [extra, setExtra] = useState({ company: '', email: '' });
  const [mode, setMode] = useState('rent');
  const [lines, setLines] = useState([LINE]);
  const [way, setWay] = useState('pickup');
  const [dates, setDates] = useState({ rentFrom: today(), rentTo: '' });
  const [stock, setStock] = useState(null); // pieces free on the chosen days
  const [discount, setDiscount] = useState('');
  const [courier, setCourier] = useState('');
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { Promise.all([api('/products'), api('/customers')]).then(([p, c]) => { setProducts(p); setCustomers(c); }, (e) => setError(e.message)); }, []);

  const renting = mode === 'rent', dated = Boolean(dates.rentFrom && dates.rentTo);
  const body = useMemo(() => ({
    items: lines.filter((l) => l.key).map((l) => ({ product: l.key, mode, qty: l.qty || 1, price: l.price === '' ? null : l.price })),
    fulfilment: way, account: account || null, discount: discount || 0, courierFee: courier === '' ? null : courier,
    ...(renting && dated && dates),
  }), [lines, way, account, discount, courier, mode, renting, dated, dates]);
  useEffect(() => {
    setQuote(null);
    if (!body.items.length || (renting && !dated)) return;
    let live = true;
    const t = setTimeout(() => api('/orders/quote', { method: 'POST', body }).then((q) => { if (live) { setQuote(q); setError(''); } }, (e) => live && setError(e.message)), 300);
    return () => { live = false; clearTimeout(t); };
  }, [body]);
  useEffect(() => {
    setStock(null);
    if (!renting || !dated) return;
    let live = true;
    api(`/stock?from=${dates.rentFrom}&to=${dates.rentTo}`).then((s) => live && setStock(s), (e) => live && setError(e.message));
    return () => { live = false; };
  }, [renting, dated, dates]);

  const setLine = (n, patch) => setLines(lines.map((l, i) => (i === n ? { ...l, ...patch } : l)));
  const choose = (id) => {
    setAccount(id);
    const c = customers.find((x) => x._id === id);
    setWho({ ...who, name: c?.name || '', phone: c?.phone || '', address: c?.address || '', pincode: c?.pincode || '' });
  };
  const switchTo = (k) => { setKnown(k); setAccount(''); setWho({ ...NOBODY, note: who.note }); };
  // someone typed as new who may already be on the list
  const digits = who.phone.replace(/\D/g, '').slice(-10);
  const same = known === 'new' && digits.length === 10 ? customers.find((c) => c.phone === digits) : null;
  const usual = (key) => quote?.lines.find((l) => l.product === key)?.price;
  const free = (p) => (renting ? stock?.[p._id] : p.saleStock);
  const left = (key) => {
    const p = products.find((x) => x._id === key), n = p && free(p);
    if (n == null) return renting && !dated ? 'Choose the return day to see how many are free.' : '';
    return renting ? `${n} of ${p.rentStock} free on these days` : `${n} in stock`;
  };
  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { const o = await api('/orders', { method: 'POST', body: { ...body, customer: who, expectedTotal: quote.total, ...(known === 'new' && { newCustomer: extra }) } }); location.hash = 'orders?open=' + o._id; }
    catch (err) { setError(err.message); setBusy(false); }
  };
  const field = (k, label, extra) => <label className={extra?.wide ? 'full' : ''}>{label}<input id={k} value={who[k]} onChange={(e) => setWho({ ...who, [k]: e.target.value })} required={!extra?.optional} type={extra?.type} inputMode={extra?.mode} maxLength={extra?.max || 80} /></label>;
  const price = renting ? 'rentPerDay' : 'buyPrice';
  const offered = products.filter((p) => p[price] != null);

  return (
    <form className="edit" onSubmit={save}>
      <h1>New order</h1>
      <section>
        <h2>Customer</h2>
        <Choice label="Customer" value={known} onChange={switchTo} options={[['new', 'New customer'], ['existing', 'Existing customer']]} />
        {known === 'existing' && <label className="full">Choose the customer<select id="account" required value={account} onChange={(e) => choose(e.target.value)}><option value="" disabled>{customers.length ? 'Choose a customer' : 'No customers saved yet'}</option>{customers.map((c) => <option key={c._id} value={c._id}>{c.company ? `${c.company} (${c.name})` : c.name}, {c.phone}</option>)}</select></label>}
        {(known === 'new' || account) && <>
          {field('name', 'Name')}{field('phone', 'Mobile number', { type: 'tel', max: 18 })}
          {same && <p className="full note">{same.company || same.name} is already saved with this number. <button type="button" className="plain" onClick={() => { setKnown('existing'); choose(same._id); }}>Use this customer</button></p>}
          {known === 'new' && <><label>Company (optional)<input id="company" maxLength={120} value={extra.company} onChange={(e) => setExtra({ ...extra, company: e.target.value })} /></label>
            <label>Email (optional)<input id="email" type="email" maxLength={200} value={extra.email} onChange={(e) => setExtra({ ...extra, email: e.target.value })} /></label></>}
          {field('address', way === 'courier' ? 'Delivery address' : 'Address (optional)', { max: 400, optional: way !== 'courier' })}{field('pincode', way === 'courier' ? 'PIN code' : 'PIN code (optional)', { mode: 'numeric', max: 6, optional: way !== 'courier' })}
          {known === 'new' && <p className="full hint">Saving the order also adds this person to your customers.</p>}
        </>}
      </section>
      <section>
        <h2>Rent or buy</h2>
        <Choice label="Rent or buy" value={mode} onChange={(k) => { setMode(k); setLines([LINE]); }} options={[['rent', 'Rent'], ['buy', 'Buy']]} />
        {renting && <><label>First day<input id="rentFrom" type="date" required value={dates.rentFrom} onChange={(e) => setDates({ rentFrom: e.target.value, rentTo: dates.rentTo && dates.rentTo < e.target.value ? '' : dates.rentTo })} /></label>
          <label>Expected return day<input id="rentTo" type="date" required min={dates.rentFrom} value={dates.rentTo} onChange={(e) => setDates({ ...dates, rentTo: e.target.value })} /></label>
          <p className="full hint">{quote?.days ? `${quote.days} ${quote.days === 1 ? 'day' : 'days'}, both days included. ` : ''}A rough return day is fine. You can change it on the order later.</p></>}
        {lines.map((l, n) => <div className="full line" key={n}>
          <label className="full">Product<select value={l.key} required onChange={(e) => setLine(n, { key: e.target.value, price: '' })}><option value="" disabled>Choose a product</option>
            {offered.map((p) => <option key={p._id} value={p._id}>{p.name}, {renting ? rentText(p) : rupees(p[price])}{free(p) != null && `, ${free(p)} ${renting ? 'free' : 'in stock'}`}</option>)}</select>
            {l.key && <small>{left(l.key)}</small>}</label>
          <Num label="Quantity" min="1" max="500" required value={l.qty} onChange={(qty) => setLine(n, { qty })} />
          <Num label={renting ? `Rent each for ${quote?.days > 1 ? `all ${quote.days} days` : 'the whole time'} (₹)` : 'Price each (₹)'} placeholder={l.key ? rupees(usual(l.key)) : ''} value={l.price} onChange={(price) => setLine(n, { price })} />
          {lines.length > 1 && <button type="button" className="plain" onClick={() => setLines(lines.filter((_, i) => i !== n))}>Remove</button>}
        </div>)}
        <button type="button" className="plain" onClick={() => setLines([...lines, LINE])}>Add another product</button>
      </section>
      <section>
        <h2>Pickup or courier</h2>
        <Choice label="Pickup or courier" value={way} onChange={setWay} options={[['pickup', 'Shop pickup'], ['courier', 'Courier']]} />
        {way === 'courier' && <Num label="Courier charge (₹)" placeholder="Usual charge" value={courier} onChange={setCourier} />}
        <Num label="Discount (₹)" placeholder="0" value={discount} onChange={setDiscount} />
        {field('note', 'Note', { optional: true, max: 500 })}
      </section>
      {quote && <div className="sumbox"><p>Items {rupees(quote.subtotal)}{quote.discount > 0 && `, discount ${rupees(quote.discount)}`}{quote.depositTotal > 0 && `, deposit ${rupees(quote.depositTotal)}`}{quote.courierFee > 0 && `, courier ${rupees(quote.courierFee)}`}</p><b>{rupees(quote.total)}</b></div>}
      {[error, ...(quote?.problems.map((p) => p.message) || [])].filter(Boolean).map((m) => <p key={m} className="bad" role="alert">{m}</p>)}
      <div className="actions"><button disabled={busy || !quote || quote.problems.length > 0}>{busy ? 'Saving…' : 'Save order'}</button><a href="#orders">Back to orders</a></div>
    </form>
  );
}

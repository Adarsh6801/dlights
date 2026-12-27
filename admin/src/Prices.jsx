import { useState } from 'react';
import { rupees } from './api.js';
import { Num } from './ui.jsx';

/** Edits what one order costs. */
export default function Prices({ o, onSave, onClose }) {
  const [items, setItems] = useState(o.items.map(({ product, mode, name, qty, price, deposit }) => ({ product, mode, name, qty, price, deposit })));
  const [discount, setDiscount] = useState(o.discount || 0);
  const [courierFee, setCourier] = useState(o.courierFee);
  const set = (n, patch) => setItems(items.map((x, i) => (i === n ? { ...x, ...patch } : x)));
  const sum = items.reduce((s, i) => s + i.price * i.qty + Number(i.deposit), 0) - discount + Number(courierFee);
  const save = (e) => { e.preventDefault(); onSave({ items: items.map(({ product, mode, price, deposit }) => ({ product, mode, price, deposit })), discount: Number(discount), courierFee: Number(courierFee) }); };
  return (
    <form className="prices" onSubmit={save}>
      {items.map((i, n) => <fieldset key={i.product + i.mode} className="pricerow"><legend>{i.qty} × {i.name}</legend>
        <Num label={i.mode === 'rent' ? `Rent each for ${o.days === 1 ? 'the day' : `all ${o.days} days`} (₹)` : 'Price each (₹)'} required value={i.price} onChange={(price) => set(n, { price })} />
        {i.mode === 'rent' && <Num label="Deposit for all (₹)" required value={i.deposit} onChange={(deposit) => set(n, { deposit })} />}</fieldset>)}
      <div className="pricerow"><Num label="Discount (₹)" required value={discount} onChange={setDiscount} />{o.fulfilment === 'courier' && <Num label="Courier (₹)" required value={courierFee} onChange={setCourier} />}</div>
      <div className="actions"><button>Save prices</button><b>New total {rupees(sum)}</b><button type="button" className="plain" onClick={onClose}>Keep old prices</button></div>
    </form>
  );
}

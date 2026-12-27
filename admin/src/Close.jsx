import { useState } from 'react';
import { day, rupees, today } from './api.js';

export const METHODS = ['UPI', 'Bank transfer', 'Card', 'Cheque', 'Cash'];

/** Records how an invoice was paid, which closes it. */
export function CloseInvoice({ o, onSave, onClose }) {
  const [p, setP] = useState({ method: 'UPI', reference: '', paidOn: today(), note: '' });
  const set = (k) => (e) => setP({ ...p, [k]: e.target.value });
  const cash = p.method === 'Cash';
  return (
    <form className="prices" onSubmit={(e) => { e.preventDefault(); onSave(p); }}>
      <h3>Close invoice {o.invoice.number}, {rupees(o.total)}</h3>
      <div className="pricerow">
        <label>Paid by<select id="method" value={p.method} onChange={set('method')}>{METHODS.map((m) => <option key={m}>{m}</option>)}</select></label>
        <label>Paid on<input id="paidOn" type="date" required max={today()} value={p.paidOn} onChange={set('paidOn')} /></label>
      </div>
      <label>{cash ? 'Receipt number (optional)' : p.method === 'Cheque' ? 'Cheque number' : 'Reference ID'}<input id="reference" required={!cash} maxLength={80} autoComplete="off" value={p.reference} onChange={set('reference')} /></label>
      <label>Note for the shop (optional)<input id="payNote" maxLength={300} value={p.note} onChange={set('note')} /></label>
      <div className="actions"><button>Close invoice and mark paid</button><button type="button" className="plain" onClick={onClose}>Not yet</button></div>
    </form>
  );
}

/** Moves the expected return day of a rental. */
export function ReturnDay({ o, onSave, onClose }) {
  const [rentTo, setTo] = useState(o.rentTo);
  return (
    <form className="prices" onSubmit={(e) => { e.preventDefault(); onSave({ rentTo }); }}>
      <label>Expected return day<input id="returnDay" type="date" required min={o.rentFrom} value={rentTo} onChange={(e) => setTo(e.target.value)} /></label>
      <p className="hint">The rent is worked out again from {day(o.rentFrom)} to this day.{o.items.some((i) => i.agreed) && ' Rent you typed in yourself stays the same; use Edit prices to change it.'}</p>
      <div className="actions"><button disabled={rentTo === o.rentTo}>Save return day</button><button type="button" className="plain" onClick={onClose}>Keep {day(o.rentTo)}</button></div>
    </form>
  );
}

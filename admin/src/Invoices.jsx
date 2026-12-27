import { api, day, rupees } from './api.js';
import { useState } from 'react';
import { CloseInvoice, METHODS } from './Close.jsx';
import Filters, { More, useList } from './Filters.jsx';

const TABS = [['open', 'Not closed'], ['closed', 'Closed'], ['cancelled', 'Cancelled'], ['all', 'All']];
const EMPTY = { open: 'Every invoice is closed.', closed: 'No closed invoices yet.', cancelled: 'No invoices of cancelled orders.', all: 'No invoices yet. Open an order and choose Create invoice.' };
const issued = (o) => new Date(o.invoice.issuedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

export default function Invoices({ query }) {
  const list = useList('invoices', query, 'state', 'open');
  const { data, open, setOpen, error, setError, load, f } = list;
  const [closing, setClosing] = useState(false);
  const change = async (o, method, body) => {
    try { await api(`/orders/${o._id}/invoice/close`, { method, body }); setClosing(false); await load(); }
    catch (e) { await load(); setError(e.message); }
  };
  const picks = [
    ['method', 'Paid by', [['', 'Any method'], ...METHODS.map((m) => [m, m])]],
    ['sort', 'Sort by', [['', 'Newest first'], ['oldest', 'Oldest first'], ['amount', 'Highest amount']]],
  ];
  return (
    <>
      <div className="head"><h1>Invoices</h1></div>
      <Filters list={list} tabs={TABS} picks={list.now === 'open' ? picks.slice(1) : picks} find="Search number, customer, phone or reference" when="Invoice date" noun="invoice" />
      {error && !data?.orders.some((o) => o._id === open) && <p className="bad" role="alert">{error}</p>}
      {data?.orders.length === 0 && <p className="empty">{f.q || f.when || f.method ? 'No invoices match. Try clearing the filters.' : EMPTY[list.now]}</p>}
      <ul className="orders">{data?.orders.map((o) => {
        const { number, closedAt, payment } = o.invoice, shown = open === o._id, off = o.status === 'cancelled';
        return (
          <li key={o._id} id={o._id}>
            <button className="summary" aria-expanded={shown} onClick={() => { setOpen(shown ? null : o._id); setClosing(false); setError(''); }}>
              <span><b>{number}</b><small>{issued(o)}</small></span>
              <span>{o.customer.company || o.customer.name}<small>{o.customer.phone}</small></span>
              <span><b>{rupees(o.total)}</b><small>{closedAt ? `${payment.method}, ${day(payment.paidOn)}` : 'Not paid'}</small></span>
              <span className={`tag ${off ? '' : closedAt ? 'live' : 'ready'}`}>{off ? 'Cancelled' : closedAt ? 'Closed' : 'Not closed'}</span>
            </button>
            {shown && <div className="detail">
              <div>
                <h3>Items</h3>
                <ul>{o.items.map((i) => <li key={i.product + i.mode}>{i.qty} × {i.name} ({i.mode}) <b>{rupees(i.total)}</b></li>)}</ul>
                <p>Items {rupees(o.subtotal)}, deposit {rupees(o.depositTotal)}, courier {rupees(o.courierFee)}{o.discount > 0 && `, discount ${rupees(o.discount)}`}</p>
                <p><b>Total {rupees(o.total)}</b></p>
              </div>
              <div>
                <h3>Payment</h3>
                {closedAt ? <>
                  <p>{payment.method}, {day(payment.paidOn)}</p>
                  {payment.reference && <p>Reference <b>{payment.reference}</b></p>}
                  {payment.note && <p>Note: {payment.note}</p>}</> : <p>{off ? 'The order was cancelled.' : 'Not paid yet.'}</p>}
                <p>Order <a href={`#orders?open=${o._id}`}>{o.code}</a></p>
              </div>
              {error && <p className="bad full" role="alert">{error}</p>}
              {closing && !closedAt && <CloseInvoice o={o} onSave={(body) => change(o, 'POST', body)} onClose={() => setClosing(false)} />}
              <div className="actions">
                {!closedAt && !off && !closing && <button onClick={() => setClosing(true)}>Close invoice</button>}
                <a className="button second" href={`/api/admin/orders/${o._id}/invoice`} target="_blank" rel="noreferrer">View or print</a>
                {closedAt && !off && <button className="plain" onClick={() => confirm(`Reopen invoice ${number}? This removes the saved payment details and marks the order not paid.`) && change(o, 'DELETE')}>Reopen invoice</button>}
              </div>
            </div>}
          </li>
        );
      })}</ul>
      <More list={list} />
    </>
  );
}

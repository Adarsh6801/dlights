import { useCallback, useEffect, useRef, useState } from 'react';
import { api, day, rupees } from './api.js';
import Prices from './Prices.jsx';

const NAMES = { new: 'New', confirmed: 'Confirmed', ready: 'Ready', handed_over: 'With customer', completed: 'Completed', cancelled: 'Cancelled' };
const isRent = (o) => Boolean(o.rentFrom);
const nextStep = (o) => ({
  new: ['confirmed', 'Confirm order'],
  confirmed: ['ready', 'Mark packed and ready'],
  ready: ['handed_over', o.fulfilment === 'pickup' ? 'Mark collected' : 'Mark sent by courier'],
  handed_over: ['completed', isRent(o) ? 'Mark returned' : 'Mark completed'],
}[o.status]);

export default function Orders({ query }) {
  const asked = new URLSearchParams(query);
  const [filter, setFilter] = useState(asked.get('status') || '');
  const [orders, setOrders] = useState(null);
  const [sum, setSum] = useState(null);
  const [open, setOpen] = useState(asked.get('open'));
  const [pricing, setPricing] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [o, s] = await Promise.all([api('/orders' + (filter ? `?status=${filter}` : '')), api('/summary')]);
      setOrders(o); setSum(s); setError('');
    } catch (e) { setError(e.message); }
  }, [filter]);
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);

  // coming from the dashboard, bring the chosen order into view once
  const arrived = useRef(!asked.get('open'));
  useEffect(() => { if (orders && !arrived.current) { arrived.current = true; document.getElementById(asked.get('open'))?.scrollIntoView({ block: 'center' }); } }, [orders]);

  const change = async (o, body, part = '', method = 'PATCH') => {
    try { await api(`/orders/${o._id}${part}`, { method, body }); setPricing(null); await load(); }
    catch (e) { await load(); setError(e.message); }
  };
  const late = (o) => o.status === 'handed_over' && isRent(o) && sum && o.rentTo < sum.today;

  return (
    <>
      <div className="head"><h1>Orders</h1><a className="button" href="#new-order">New order</a></div>
      {sum && <div className="counts">
        <button onClick={() => setFilter('new')} className={sum.fresh ? 'hot' : ''}><b>{sum.fresh}</b>new to confirm</button>
        <button onClick={() => setFilter('todo')}><b>{sum.goingOut}</b>to pack or hand over</button>
        <button onClick={() => setFilter('due')}><b>{sum.dueBack}</b>due back today</button>
        <button onClick={() => setFilter('late')} className={sum.overdue ? 'hot' : ''}><b>{sum.overdue}</b>overdue</button>
      </div>}
      <div className="chips">
        {[['', 'All'], ...Object.entries(NAMES), ['todo', 'To hand over'], ['due', 'Due back today'], ['late', 'Overdue'], ['unpaid', 'Not paid'], ['deposits', 'Deposits held']].map(([k, n]) => <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{n}</button>)}
      </div>
      {error && <p className="bad" role="alert">{error}</p>}
      {orders?.length === 0 && <p className="empty">No orders here.</p>}
      <ul className="orders">{orders?.map((o) => {
        const step = nextStep(o), shown = open === o._id;
        return (
          <li key={o._id} id={o._id}>
            <button className="summary" aria-expanded={shown} onClick={() => setOpen(shown ? null : o._id)}>
              <span><b>{o.customer.company || o.customer.name}</b><small>{o.code}, {new Date(o.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</small></span>
              <span>{isRent(o) ? `Rent ${day(o.rentFrom)} to ${day(o.rentTo)}` : 'Buy'}<small>{o.fulfilment === 'pickup' ? 'Shop pickup' : 'Courier'}</small></span>
              <span><b>{rupees(o.total)}</b><small>{o.paid ? 'Paid' : 'Not paid'}</small></span>
              <span className={`tag ${o.status} ${late(o) ? 'late' : ''}`}>{late(o) ? 'Overdue' : NAMES[o.status]}</span>
            </button>
            {shown && <div className="detail">
              <div>
                <h3>Items</h3>
                <ul>{o.items.map((i) => <li key={i.product + i.mode}>{i.qty} × {i.name} ({i.mode}) <b>{rupees(i.total)}</b></li>)}</ul>
                <p>Items {rupees(o.subtotal)}, deposit {rupees(o.depositTotal)}, courier {rupees(o.courierFee)}{o.discount > 0 && `, discount ${rupees(o.discount)}`}</p>
                <p><b>Total {rupees(o.total)}</b></p>
              </div>
              <div>
                <h3>Customer</h3>
                {o.customer.company && <p>{o.customer.company}, {o.customer.name}</p>}
                <p><a href={`tel:+91${o.customer.phone}`}>{o.customer.phone}</a></p>
                {o.customer.address && <p>{o.customer.address} {o.customer.pincode}</p>}
                {o.customer.note && <p>Note: {o.customer.note}</p>}
              </div>
              {pricing === o._id && <Prices o={o} onSave={(body) => change(o, body, '/prices')} onClose={() => setPricing(null)} />}
              <div className="actions">
                {step && <button onClick={() => change(o, { status: step[0] })}>{step[1]}</button>}
                <label className="check"><input type="checkbox" checked={o.paid} onChange={(e) => change(o, { paid: e.target.checked })} />Paid</label>
                {o.depositTotal > 0 && <label className="check"><input type="checkbox" checked={o.depositReturned} onChange={(e) => change(o, { depositReturned: e.target.checked })} />Deposit returned</label>}
                {!['completed', 'cancelled'].includes(o.status) && pricing !== o._id && <button className="second" disabled={o.paid} title={o.paid ? 'Untick Paid to change prices' : undefined} onClick={() => setPricing(o._id)}>Edit prices</button>}
                {o.invoice?.number ? <a className="button second" href={`/api/admin/orders/${o._id}/invoice`} target="_blank" rel="noreferrer">Open invoice {o.invoice.number}</a>
                  : o.status !== 'cancelled' && <button className="second" onClick={() => change(o, {}, '/invoice', 'POST')}>Create invoice</button>}
                {['new', 'confirmed', 'ready'].includes(o.status) && <button className="plain" onClick={() => confirm(`Cancel order ${o.code}? This cannot be undone.`) && change(o, { status: 'cancelled' })}>Cancel order</button>}
              </div>
            </div>}
          </li>
        );
      })}</ul>
    </>
  );
}

import { useState } from 'react';
import { api, day, rupees, today } from './api.js';
import { ReturnDay } from './Close.jsx';
import Filters, { More, useList } from './Filters.jsx';
import Prices from './Prices.jsx';

const NAMES = { new: 'New', confirmed: 'Confirmed', ready: 'Ready', handed_over: 'With customer', completed: 'Completed', cancelled: 'Cancelled' };
const isRent = (o) => Boolean(o.rentFrom);
const nextStep = (o) => ({
  new: ['confirmed', 'Confirm order'],
  confirmed: ['ready', 'Mark packed and ready'],
  ready: ['handed_over', o.fulfilment === 'pickup' ? 'Mark collected' : 'Mark sent by courier'],
  handed_over: ['completed', isRent(o) ? 'Mark returned' : 'Mark completed'],
}[o.status]);

const TABS = [['all', 'All'], ['pending', 'Pending'], ['out', 'With customer'], ['completed', 'Completed'], ['cancelled', 'Cancelled']];
const NEW = ['new', 'New, to confirm'], TODO = ['todo', 'To pack or hand over'], READY = ['ready', 'Ready to hand over'], DUE = ['due', 'Due back today'], LATE = ['late', 'Overdue'], UNPAID = ['unpaid', 'Not paid'], HELD = ['deposits', 'Deposit to give back'];
const SHOW = { all: [NEW, TODO, DUE, LATE, UNPAID, HELD], pending: [NEW, TODO, READY, UNPAID], out: [DUE, LATE, UNPAID, HELD], completed: [UNPAID, HELD], cancelled: [HELD] };

export default function Orders({ query }) {
  const list = useList('orders', query, 'status', 'all');
  const { data, open, setOpen, error, setError, load, f } = list;
  const [task, setTask] = useState(''); // the form open inside an order: prices or return
  const picks = [
    ['only', 'Show', [['', 'Everything'], ...SHOW[list.now] || SHOW.all]],
    ['mode', 'Type', [['', 'Rent and buy'], ['rent', 'Rent'], ['buy', 'Buy']]],
    ['sort', 'Sort by', [['', 'Newest first'], ['oldest', 'Oldest first'], ['return', 'Return day (rentals only)'], ['amount', 'Highest amount']]],
  ];

  const change = async (o, body, part = '', method = 'PATCH') => {
    try { await api(`/orders/${o._id}${part}`, { method, body }); setTask(''); await load(); }
    catch (e) {
      if (e.data?.clash && confirm(`${e.message} Change the day anyway?`)) return change(o, { ...body, force: true }, part, method);
      await load(); setError(e.message);
    }
  };
  const late = (o) => o.status === 'handed_over' && isRent(o) && o.rentTo < today();
  const invoice = async (o) => {
    try { await api(`/orders/${o._id}/invoice`, { method: 'POST', body: {} }); location.hash = `invoices?open=${o._id}`; } catch (e) { setError(e.message); }
  };

  return (
    <>
      <div className="head"><h1>Orders</h1><a className="button" href="#new-order">New order</a></div>
      <Filters list={list} tabs={TABS} picks={picks} find="Search name, phone, order or product" when="Order date" noun="order" />
      {error && !data?.orders.some((o) => o._id === open) && <p className="bad" role="alert">{error}</p>}
      {data?.orders.length === 0 && <p className="empty">{f.q || f.only || f.mode || f.when ? 'No orders match. Try clearing the filters.' : 'No orders here.'}</p>}
      <ul className="orders">{data?.orders.map((o) => {
        const step = nextStep(o), shown = open === o._id, bill = o.invoice?.number, closed = Boolean(o.invoice?.closedAt), live = !['completed', 'cancelled'].includes(o.status);
        return (
          <li key={o._id} id={o._id}>
            <button className="summary" aria-expanded={shown} onClick={() => { setOpen(shown ? null : o._id); setTask(''); setError(''); }}>
              <span><b>{o.customer.company || o.customer.name}</b><small>{o.code}, {new Date(o.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</small></span>
              <span>{isRent(o) ? `Rent ${day(o.rentFrom)} to ${day(o.rentTo)}` : 'Buy'}<small>{o.fulfilment === 'pickup' ? 'Shop pickup' : 'Courier'}</small></span>
              <span><b>{rupees(o.total)}</b><small>{o.paid ? 'Paid' : bill && o.status !== 'cancelled' ? 'Invoice not closed' : 'Not paid'}</small></span>
              <span className={`tag ${o.status} ${late(o) ? 'late' : ''}`}>{late(o) ? 'Overdue' : NAMES[o.status]}</span>
            </button>
            {shown && <div className="detail">
              <div>
                <h3>Items</h3>
                <ul>{o.items.map((i) => <li key={i.product + i.mode}>{i.qty} × {i.name} ({i.mode}) <b>{rupees(i.total)}</b></li>)}</ul>
                <p>Items {rupees(o.subtotal)}, deposit {rupees(o.depositTotal)}, courier {rupees(o.courierFee)}{o.discount > 0 && `, discount ${rupees(o.discount)}`}</p>
                <p><b>Total {rupees(o.total)}</b></p>
                {isRent(o) && <p>{o.returnedOn ? `Returned ${day(o.returnedOn)}` : live && `Expected back ${day(o.rentTo)}`}</p>}
              </div>
              <div>
                <h3>Customer</h3>
                {o.customer.company && <p>{o.customer.company}, {o.customer.name}</p>}
                <p><a href={`tel:+91${o.customer.phone}`}>{o.customer.phone}</a></p>
                {o.customer.address && <p>{o.customer.address} {o.customer.pincode}</p>}
                {o.customer.note && <p>Note: {o.customer.note}</p>}
              </div>
              {error && <p className="bad full" role="alert">{error}</p>}
              {task === 'prices' && <Prices o={o} onSave={(body) => change(o, body, '/prices')} onClose={() => setTask('')} />}
              {task === 'return' && <ReturnDay o={o} onSave={(body) => change(o, body, '/return')} onClose={() => setTask('')} />}
              <div className="actions">
                {step && <button onClick={() => change(o, { status: step[0] })}>{step[1]}</button>}
                {(!bill || (o.paid && !closed)) && <label className="check"><input type="checkbox" checked={o.paid} onChange={(e) => change(o, { paid: e.target.checked })} />Paid</label>}
                {o.depositTotal > 0 && <label className="check"><input type="checkbox" checked={o.depositReturned} onChange={(e) => change(o, { depositReturned: e.target.checked })} />Deposit returned</label>}
                {live && isRent(o) && !o.paid && task !== 'return' && <button className="second" onClick={() => setTask('return')}>Change return day</button>}
                {live && !closed && task !== 'prices' && <button className="second" disabled={o.paid} title={o.paid ? 'Untick Paid to change prices' : undefined} onClick={() => setTask('prices')}>Edit prices</button>}
                {bill ? <a className="button second" href={`#invoices?state=${o.status === 'cancelled' ? 'cancelled' : closed ? 'closed' : 'open'}&open=${o._id}`}>{closed || o.status === 'cancelled' ? 'Open' : 'Open and close'} invoice {bill}</a>
                  : o.status !== 'cancelled' && <button className="second" onClick={() => invoice(o)}>Create invoice</button>}
                {['new', 'confirmed', 'ready'].includes(o.status) && <button className="plain" onClick={() => confirm(`Cancel order ${o.code}? This cannot be undone.`) && change(o, { status: 'cancelled' })}>Cancel order</button>}
              </div>
            </div>}
          </li>
        );
      })}</ul>
      <More list={list} />
    </>
  );
}

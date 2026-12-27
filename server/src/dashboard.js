import { Order, Post, Product, Work, getSettings } from './models.js';
import { OPEN_INVOICE, addDays, today } from './orders.js';

export const PERIODS = ['7d', '30d', '13w', '12m'];
const OPEN = ['new', 'confirmed', 'ready'];

// the calendar day in India on which something happened
const dayOf = (date) => new Date(date.getTime() + 5.5 * 3600000).toISOString().slice(0, 10);
export const startOf = (day) => new Date(day + 'T00:00:00+05:30');
const addMonths = (day, n) => { const d = new Date(day); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };

/** The bars of a period, and the equally long period before it. `to` is not included. */
export function span(period, t) {
  const end = addDays(t, 1);
  if (period === '12m') {
    const starts = Array.from({ length: 12 }, (_, i) => addMonths(t, i - 11));
    // last year up to the same day; the last day of February may spill into March by a day
    const lastYear = `${Number(t.slice(0, 4)) - 1}${t.slice(4)}`;
    return { starts, from: starts[0], end, before: addMonths(t, -23), beforeEnd: addDays(lastYear, 1) };
  }
  const step = period === '13w' ? 7 : 1, n = { '7d': 7, '30d': 30, '13w': 13 }[period];
  const from = addDays(end, -n * step);
  return { starts: Array.from({ length: n }, (_, i) => addDays(from, i * step)), from, end, before: addDays(from, -n * step), beforeEnd: from };
}

/** What an order earned from renting and from selling: items less discount, without deposits and courier. */
export function earned(o) {
  const keep = o.subtotal ? (o.subtotal - (o.discount || 0)) / o.subtotal : 0;
  const rentItems = o.items.reduce((s, i) => s + (i.mode === 'rent' ? i.total : 0), 0);
  const rent = Math.round(rentItems * keep);
  return { rent, sale: o.subtotal - (o.discount || 0) - rent, keep };
}

async function sales(period, t) {
  const s = span(period, t);
  const orders = await Order.find({ status: { $ne: 'cancelled' }, createdAt: { $gte: startOf(s.before), $lt: startOf(s.end) } }).select('createdAt items subtotal discount').lean();
  const bars = s.starts.map((from, i) => ({ from, to: addDays(s.starts[i + 1] || s.end, -1), rent: 0, sale: 0, orders: 0 }));
  const top = new Map();
  let before = 0;
  for (const o of orders) {
    const day = dayOf(o.createdAt), e = earned(o);
    if (day < s.from) { if (day < s.beforeEnd) before += e.rent + e.sale; continue; }
    const bar = bars.findLast((b) => b.from <= day);
    bar.rent += e.rent; bar.sale += e.sale; bar.orders += 1;
    for (const i of o.items) {
      const key = String(i.product), p = top.get(key) || { product: key, name: i.name, rent: 0, sale: 0 };
      p[i.mode === 'rent' ? 'rent' : 'sale'] += i.total * e.keep;
      top.set(key, p);
    }
  }
  const sum = (k) => bars.reduce((n, b) => n + b[k], 0);
  return {
    period, bars, before, rent: sum('rent'), sale: sum('sale'), orders: sum('orders'),
    top: [...top.values()].map((p) => ({ ...p, rent: Math.round(p.rent), sale: Math.round(p.sale) })).sort((a, b) => b.rent + b.sale - a.rent - a.sale).slice(0, 5),
  };
}

/** Rentals leaving and returning on each of the next seven days. Late hand-overs stay on today. */
async function week(t) {
  const last = addDays(t, 6);
  const orders = await Order.find({ rentFrom: { $ne: null }, $or: [{ status: { $in: OPEN }, rentFrom: { $lte: last } }, { status: 'handed_over', rentTo: { $gte: t, $lte: last } }] })
    .select('code customer.name customer.company status rentFrom rentTo fulfilment').sort({ createdAt: 1 }).lean();
  const days = Array.from({ length: 7 }, (_, i) => ({ day: addDays(t, i), out: [], back: [] }));
  for (const o of orders) {
    const item = { id: String(o._id), code: o.code, name: o.customer.company || o.customer.name, status: o.status, courier: o.fulfilment === 'courier' };
    if (o.status !== 'handed_over') days.find((d) => d.day === (o.rentFrom < t ? t : o.rentFrom)).out.push({ ...item, late: o.rentFrom < t });
    days.find((d) => d.day === o.rentTo)?.back.push(item);
  }
  return days;
}

/** One of the lists on the home page: how many there are, and the first few. */
async function list(filter, sort) {
  const [total, orders] = await Promise.all([
    Order.countDocuments(filter),
    Order.find(filter).select('code customer.name customer.company customer.phone status rentFrom rentTo total invoice.number invoice.issuedAt createdAt').sort(sort).limit(5).lean(),
  ]);
  return { total, orders: orders.map((o) => ({ id: String(o._id), code: o.code, name: o.customer?.company || o.customer?.name, phone: o.customer?.phone, status: o.status, rentFrom: o.rentFrom, rentTo: o.rentTo, total: o.total, invoice: o.invoice?.number, issued: o.invoice?.issuedAt && dayOf(o.invoice.issuedAt), placed: dayOf(o.createdAt) })) };
}

export async function dashboard(period) {
  const t = today();
  const [fresh, toPack, dueBack, late, owing, held, out, products, shop, posts, everOrdered, figures, days] = await Promise.all([
    Order.countDocuments({ status: 'new' }),
    Order.countDocuments({ status: { $in: ['confirmed', 'ready'] } }),
    Order.countDocuments({ status: 'handed_over', rentTo: t }),
    Order.countDocuments({ status: 'handed_over', rentTo: { $ne: null, $lt: t } }),
    Order.find(UNPAID).select('total depositTotal status').lean(),
    Order.find(HELD).select('depositTotal').lean(),
    Order.find({ status: 'handed_over', rentFrom: { $ne: null } }).select('items').lean(),
    Product.find({ active: true }).select('name image buyPrice rentPerDay saleStock rentStock').lean(),
    getSettings(), Post.exists({ published: true }), Order.exists({}), sales(period, t), week(t),
  ]);
  const away = {};
  for (const o of out) for (const i of o.items) if (i.mode === 'rent') away[i.product] = (away[i.product] || 0) + i.qty;
  const rental = products.filter((p) => p.rentPerDay != null && p.rentStock > 0).map((p) => ({ id: String(p._id), name: p.name, out: away[p._id] || 0, own: p.rentStock }));
  const [returns, orders, invoices] = await Promise.all([list(OUT, { rentTo: 1 }), list(PENDING, { createdAt: 1 }), list(OPEN_INVOICE, { 'invoice.issuedAt': 1 })]);
  return {
    today: t,
    pending: { returns, orders, invoices },
    now: { fresh, toPack, dueBack, late },
    money: {
      // a finished order that was never paid no longer owes its deposit
      owed: owing.reduce((s, o) => s + o.total - (o.status === 'completed' ? o.depositTotal : 0), 0), owedOrders: owing.length,
      held: held.reduce((s, o) => s + o.depositTotal, 0), heldOrders: held.length,
    },
    week: days,
    rental: { out: rental.reduce((s, p) => s + p.out, 0), own: rental.reduce((s, p) => s + p.own, 0), products: rental.sort((a, b) => b.out / b.own - a.out / a.own || b.own - a.own).slice(0, 5) },
    low: products.filter((p) => p.buyPrice != null && p.saleStock < 3).sort((a, b) => a.saleStock - b.saleStock).map((p) => ({ id: String(p._id), name: p.name, left: p.saleStock })),
    sales: figures,
    setup: {
      contact: Boolean(shop.phone && shop.address), owner: Boolean(shop.ownerName),
      photos: products.filter((p) => p.image && !p.image.startsWith('/renders/')).length, products: products.length, blog: Boolean(posts), work: Boolean(await Work.exists({ published: true })), order: Boolean(everOrdered),
    },
  };
}

// also used by lists.js, so a figure and the list it opens always agree
export const UNPAID = { paid: false, status: { $nin: ['new', 'cancelled'] } };
export const OUT = { status: 'handed_over', rentTo: { $ne: null } };
export const PENDING = { status: { $in: OPEN } };
export const HELD = { paid: true, depositReturned: false, depositTotal: { $gt: 0 } };

import { z } from 'zod';
import { Order } from './models.js';
import { HELD, PENDING, UNPAID, startOf } from './dashboard.js';
import { OPEN_INVOICE, addDays, today } from './orders.js';

const text = z.string().trim().max(80).catch('');
const day = z.iso.date().optional().catch(undefined);
const shared = { q: text, from: day, to: day, limit: z.coerce.number().int().min(1).max(1000).catch(50), keep: z.string().regex(/^[a-f\d]{24}$/).optional().catch(undefined) };
const live = { $ne: 'cancelled' };

const ORDER_TABS = { all: {}, pending: PENDING, out: { status: 'handed_over' }, completed: { status: 'completed' }, cancelled: { status: 'cancelled' } };
const INVOICE_TABS = { open: OPEN_INVOICE, closed: { 'invoice.closedAt': { $ne: null }, status: live }, cancelled: { status: 'cancelled' }, all: {} };
const only = () => ({
  new: { status: 'new' },
  todo: { status: { $in: ['confirmed', 'ready'] } },
  ready: { status: 'ready' },
  due: { status: 'handed_over', rentTo: today() },
  late: { status: 'handed_over', rentTo: { $ne: null, $lt: today() } },
  unpaid: UNPAID,
  deposits: HELD,
});

/** Finds typed words anywhere in the given fields. A phone number may be typed with spaces or +91. */
function matching(q, fields) {
  if (!q) return {};
  const like = (s) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const digits = q.replace(/\D/g, '');
  return { $or: [...fields.map((f) => ({ [f]: like(q) })), ...(/^[\d\s+-]+$/.test(q) && digits.length > 3 ? [{ 'customer.phone': like(digits.slice(-10)) }] : [])] };
}
const between = (field, from, to) => (from || to ? { [field]: { ...(from && { $gte: startOf(from) }), ...(to && { $lt: startOf(addDays(to, 1)) }) } } : {});

/**
 * One page of a list. `base` applies to every tab, so the number on each tab is what opening it will show.
 * `keep` is an order to include even when it no longer matches, so one being worked on does not vanish.
 */
async function page({ base, tabs, tab, extra = {}, sort, limit, keep }) {
  const filter = { $and: [...base, tabs[tab], extra] };
  const names = Object.keys(tabs);
  const [orders, total, money, ...counts] = await Promise.all([
    Order.find(filter).sort({ ...sort, _id: -1 }).limit(limit).lean(),
    Order.countDocuments(filter),
    Order.aggregate([{ $match: { $and: [filter, { status: live }] } }, { $group: { _id: null, sum: { $sum: '$total' } } }]),
    ...names.map((n) => Order.countDocuments({ $and: [...base, tabs[n]] })),
  ]);
  if (keep && !orders.some((o) => String(o._id) === keep)) {
    const o = await Order.findById(keep).lean();
    if (o) orders.unshift(o);
  }
  return { orders, total, amount: money[0]?.sum || 0, counts: Object.fromEntries(names.map((n, i) => [n, counts[i]])) };
}

export function listOrders(query) {
  const picks = only();
  const f = z.object({
    ...shared,
    status: z.enum(Object.keys(ORDER_TABS)).catch('all'),
    only: z.enum(Object.keys(picks)).optional().catch(undefined),
    mode: z.enum(['rent', 'buy']).optional().catch(undefined),
    sort: z.enum(['newest', 'oldest', 'return', 'amount']).catch('newest'),
  }).parse(query);
  return page({
    ...f, tabs: ORDER_TABS, tab: f.status, extra: picks[f.only],
    base: [matching(f.q, ['code', 'customer.name', 'customer.company', 'customer.phone', 'items.name', 'invoice.number']), between('createdAt', f.from, f.to), f.mode ? { 'items.mode': f.mode } : {}, f.sort === 'return' ? { rentTo: { $ne: null } } : {}],
    sort: { newest: { createdAt: -1 }, oldest: { createdAt: 1 }, return: { rentTo: 1 }, amount: { total: -1 } }[f.sort],
  });
}

export function listInvoices(query) {
  const f = z.object({ ...shared, state: z.enum(Object.keys(INVOICE_TABS)).catch('open'), method: text, sort: z.enum(['newest', 'oldest', 'amount']).catch('newest') }).parse(query);
  return page({
    ...f, tabs: INVOICE_TABS, tab: f.state,
    base: [{ 'invoice.number': { $gt: '' } }, matching(f.q, ['invoice.number', 'invoice.payment.reference', 'code', 'customer.name', 'customer.company', 'customer.phone']), between('invoice.issuedAt', f.from, f.to), f.method ? { 'invoice.payment.method': f.method } : {}],
    sort: { newest: { 'invoice.issuedAt': -1 }, oldest: { 'invoice.issuedAt': 1 }, amount: { total: -1 } }[f.sort],
  });
}

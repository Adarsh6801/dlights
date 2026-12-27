import { randomInt } from 'node:crypto';
import { Product, Order, Settings, getSettings } from './models.js';

export class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}

const DAY = 86400000;
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
export const addDays = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
export const countDays = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1;

export function checkDates(from, to, allowPast = false) {
  if (!from || !to) throw new HttpError(400, 'Choose your rental dates.');
  if (!allowPast && from < today()) throw new HttpError(400, 'The rental cannot start in the past.');
  if (to < from) throw new HttpError(400, 'The return date is before the start date.');
  if (countDays(from, to) > 60) throw new HttpError(400, 'For rentals longer than 60 days, please contact the shop.');
}

/** Pieces of a product free on every day of the range. */
export async function freeToRent(product, from, to) {
  const now = today();
  const orders = await Order.find({
    status: { $nin: ['completed', 'cancelled'] },
    rentFrom: { $lte: to },
    // items still out after their return date are unavailable until they come back
    $or: [{ rentTo: { $gte: from } }, { status: 'handed_over' }],
    items: { $elemMatch: { product: product._id, mode: 'rent' } },
  }).lean();
  let peak = 0;
  for (let day = from; day <= to; day = addDays(day, 1)) {
    let used = 0;
    for (const o of orders) {
      const end = o.status === 'handed_over' && o.rentTo < now ? now : o.rentTo;
      if (o.rentFrom <= day && end >= day) {
        for (const i of o.items) if (i.mode === 'rent' && i.product.equals(product._id)) used += i.qty;
      }
    }
    peak = Math.max(peak, used);
  }
  return Math.max(0, product.rentStock - peak);
}

/**
 * Prices a cart from the database. Problems are listed instead of thrown so the cart can show them.
 * customer: whose special prices apply. byShop: set by the admin, who may also give prices, a discount and past dates.
 */
export async function quote({ items, fulfilment, rentFrom, rentTo, discount = 0, courierFee: courier }, { customer, byShop = false } = {}) {
  const merged = new Map();
  for (const i of items) {
    const key = `${i.product}:${i.mode}`;
    merged.set(key, { ...i, qty: (merged.get(key)?.qty || 0) + i.qty });
  }
  const renting = items.some((i) => i.mode === 'rent');
  const problems = [];
  let days = 0;
  if (renting) {
    try { checkDates(rentFrom, rentTo, byShop); days = countDays(rentFrom, rentTo); }
    catch (e) { problems.push({ message: e.message }); }
  }
  const found = await Product.find({ _id: { $in: items.map((i) => i.product) }, ...(!byShop && { active: true }) }).lean();
  const byId = new Map(found.map((p) => [String(p._id), p]));
  const lines = [];
  for (const i of merged.values()) {
    const p = byId.get(i.product);
    const field = i.mode === 'buy' ? 'buyPrice' : 'rentPerDay';
    const special = customer?.prices?.find((x) => String(x.product) === i.product)?.[field];
    const usual = p && p[field];
    const price = usual == null ? null : (byShop ? i.price : null) ?? special ?? usual;
    const issue = (message) => problems.push({ product: i.product, mode: i.mode, message });
    if (!p || price == null) {
      issue(p ? `${p.name} is no longer available to ${i.mode}.` : 'A product in your cart is no longer available.');
      continue;
    }
    if (i.mode === 'buy' || days) {
      const free = i.mode === 'buy' ? p.saleStock : await freeToRent(p, rentFrom, rentTo);
      if (i.qty > free) issue(free ? `Only ${free} of ${p.name} available${i.mode === 'rent' ? ' on those dates' : ''}.` : `${p.name} is ${i.mode === 'rent' ? 'fully booked on those dates' : 'out of stock'}.`);
    }
    lines.push({
      product: String(p._id), name: p.name, mode: i.mode, qty: i.qty, price,
      deposit: i.mode === 'rent' ? p.deposit * i.qty : 0,
      total: price * i.qty * (i.mode === 'rent' ? days : 1),
    });
  }
  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  const depositTotal = lines.reduce((s, l) => s + l.deposit, 0);
  const courierFee = fulfilment !== 'courier' ? 0 : (byShop ? courier : null) ?? (await getSettings()).courierFee;
  const less = byShop ? discount : 0;
  if (less > subtotal) problems.push({ message: 'The discount is more than the price of the items.' });
  return { lines, days, subtotal, depositTotal, courierFee, discount: less, total: subtotal - less + depositTotal + courierFee, problems };
}

// Orders are created one at a time so two customers cannot book the last piece.
// This holds for a single API process; several processes would need a MongoDB transaction.
let queue = Promise.resolve();
const oneAtATime = (fn) => {
  const run = queue.then(fn);
  queue = run.catch(() => {});
  return run;
};

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => 'DL-' + Array.from({ length: 7 }, () => LETTERS[randomInt(LETTERS.length)]).join('');

export const placeOrder = (input, who = {}) => oneAtATime(async () => {
  const q = await quote(input, who);
  if (q.problems.length) throw new HttpError(409, q.problems[0].message, { problems: q.problems });
  if (q.total !== input.expectedTotal) throw new HttpError(409, 'Prices changed since you opened the cart. Please check the new total.', { changed: true });

  const taken = [];
  const giveBack = () => Promise.all(taken.map((l) => Product.updateOne({ _id: l.product }, { $inc: { saleStock: l.qty } })));
  try {
    for (const l of q.lines.filter((x) => x.mode === 'buy')) {
      const r = await Product.updateOne({ _id: l.product, saleStock: { $gte: l.qty } }, { $inc: { saleStock: -l.qty } });
      if (!r.modifiedCount) throw new HttpError(409, `${l.name} just went out of stock.`);
      taken.push(l);
    }
    return await Order.create({
      code: newCode(), status: who.byShop ? 'confirmed' : 'new', discount: q.discount,
      customer: { ...input.customer, ...(who.customer && { account: who.customer._id, company: who.customer.company, email: who.customer.email }) }, fulfilment: input.fulfilment,
      rentFrom: q.days ? input.rentFrom : null, rentTo: q.days ? input.rentTo : null, days: q.days,
      items: q.lines, subtotal: q.subtotal, courierFee: q.courierFee, depositTotal: q.depositTotal, total: q.total,
    });
  } catch (e) {
    await giveBack();
    throw e;
  }
});

const NEXT = {
  new: ['confirmed', 'cancelled'],
  confirmed: ['ready', 'cancelled'],
  ready: ['handed_over', 'cancelled'],
  handed_over: ['completed'],
};

export async function moveOrder(id, status) {
  const from = Object.keys(NEXT).filter((s) => NEXT[s].includes(status));
  const order = await Order.findOneAndUpdate({ _id: id, status: { $in: from } }, { status }, { returnDocument: 'after' });
  if (!order) throw new HttpError(409, 'This order has already moved on. Refresh and try again.');
  if (status === 'cancelled') {
    for (const i of order.items) if (i.mode === 'buy') await Product.updateOne({ _id: i.product }, { $inc: { saleStock: i.qty } });
  }
  return order;
}

/** Changes the prices of one order. Quantities, dates and stock stay as they are. */
export const editPrices = (id, { items, discount, courierFee }) => oneAtATime(async () => {
  const o = await Order.findById(id);
  if (!o) throw new HttpError(404, 'Order not found.');
  if (['completed', 'cancelled'].includes(o.status)) throw new HttpError(409, 'This order is closed, so its prices cannot change.');
  if (o.paid) throw new HttpError(409, 'This order is marked paid. Untick Paid first to change prices.');
  for (const line of o.items) {
    const change = items.find((i) => i.product === String(line.product) && i.mode === line.mode);
    if (!change) continue;
    line.price = change.price;
    line.total = change.price * line.qty * (line.mode === 'rent' ? o.days : 1);
    if (line.mode === 'rent') line.deposit = change.deposit;
  }
  o.subtotal = o.items.reduce((s, l) => s + l.total, 0);
  o.depositTotal = o.items.reduce((s, l) => s + l.deposit, 0);
  if (discount > o.subtotal) throw new HttpError(400, 'The discount is more than the price of the items.');
  o.discount = discount;
  o.courierFee = o.fulfilment === 'courier' ? courierFee : 0;
  o.total = o.subtotal - o.discount + o.courierFee + o.depositTotal;
  if (o.invoice?.number) o.invoice.revisedAt = new Date();
  await o.save();
  return o;
});

/** Gives the order the next invoice number, once. */
export const issueInvoice = (id) => oneAtATime(async () => {
  const o = await Order.findById(id);
  if (!o) throw new HttpError(404, 'Order not found.');
  if (o.invoice?.number) return o;
  if (o.status === 'cancelled') throw new HttpError(409, 'A cancelled order cannot be invoiced.');
  const { invoiceSeq } = await Settings.findByIdAndUpdate('shop', { $inc: { invoiceSeq: 1 } }, { upsert: true, returnDocument: 'after' });
  o.invoice = { number: 'INV-' + String(invoiceSeq).padStart(4, '0'), issuedAt: new Date() };
  await o.save();
  return o;
});

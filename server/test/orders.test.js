import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import http from 'node:http';

process.env.JWT_SECRET = 'test-secret';
// A stand-in for S3 that keeps objects in memory
const objects = new Map();
const s3 = http.createServer(async (req, res) => {
  const key = req.url.split('?')[0];
  if (req.method === 'PUT') { const parts = []; for await (const p of req) parts.push(p); objects.set(key, Buffer.concat(parts)); return res.end(); }
  if (req.method === 'DELETE') { objects.delete(key); return res.writeHead(204).end(); }
  if (objects.has(key)) return res.end(objects.get(key));
  res.writeHead(404, { 'content-type': 'application/xml' }).end('<Error><Code>NoSuchKey</Code></Error>');
});
await new Promise((r) => s3.listen(0, '127.0.0.1', r));
Object.assign(process.env, { S3_BUCKET: 'test-bucket', S3_PREFIX: 'shop', S3_ENDPOINT: `http://127.0.0.1:${s3.address().port}`, AWS_ACCESS_KEY_ID: 'test', AWS_SECRET_ACCESS_KEY: 'test', AWS_REGION: 'ap-south-1' });
const { createApp } = await import('../src/app.js');
const { customerToken } = await import('../src/accounts.js');
const { Product, Order, Admin, Settings, Customer, Category, Post, Work, addFirstCategories } = await import('../src/models.js');
const { rentCost, today } = await import('../src/orders.js');
const { span } = await import('../src/dashboard.js');

let base, server, lamp, buyer, me, boss;
const day = (n) => new Date(Date.parse(today()) + n * 86400000).toISOString().slice(0, 10);
const call = async (method, url, body, cookie) => {
  const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...((cookie ?? me) && { cookie: cookie ?? me }) }, body: body && JSON.stringify(body) });
  return { status: r.status, body: r.headers.get('content-type').includes('json') ? await r.json() : await r.text(), cookie: r.headers.get('set-cookie')?.split(';')[0] };
};
const order = (mode, qty, expectedTotal, extra = {}) => ({
  items: [{ product: String(lamp._id), mode, qty }], fulfilment: 'pickup', expectedTotal,
  customer: { name: 'Test Person', phone: '+91 98765 43210' },
  ...(mode === 'rent' && { rentFrom: day(2), rentTo: day(4) }), ...extra,
});

before(async () => {
  await mongoose.connect('mongodb://127.0.0.1:27017/dlights_test');
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
});
beforeEach(async () => {
  await Promise.all([Product, Order, Admin, Settings, Customer, Category, Post, Work].map((m) => m.deleteMany({})));
  lamp = await Product.create({ name: 'Lamp', slug: 'lamp', category: 'mh', buyPrice: 100, rentPerDay: 10, deposit: 50, saleStock: 3, rentStock: 2 });
  const admin = await Admin.create({ username: 'boss', passwordHash: await bcrypt.hash('test-only-pass', 4) });
  boss = 'admin=' + jwt.sign({ sub: admin.id, role: 'admin' }, 'test-secret');
  buyer = await Customer.create({ type: 'individual', name: 'Test Person', email: 'a@example.com', phone: '9876543210', passwordHash: await bcrypt.hash('test-only-pass', 4), document: { type: 'Aadhaar', file: 'none.pdf' } });
  me = 'customer=' + customerToken(buyer);
  await addFirstCategories();
});
after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); server.close(); s3.close(); });

test('rent is priced per day, both days included, plus deposit', async () => {
  const q = await call('POST', '/orders/quote', order('rent', 2, 0));
  assert.equal(q.body.days, 3);
  assert.equal(q.body.subtotal, 60);
  assert.equal(q.body.total, 160);
});
test('rent can have set prices for some days, and the cheapest mix is charged', async () => {
  assert.deepEqual([1, 2, 3, 4, 6, 7].map((d) => rentCost(10, [{ days: 3, price: 20 }], d)), [10, 20, 20, 30, 40, 50]);
  assert.deepEqual([1, 3, 4].map((d) => rentCost(0, [{ days: 3, price: 20 }], d)), [20, 20, 40]); // no one-day price
  assert.deepEqual([5, 7, 9].map((d) => rentCost(10, [{ days: 3, price: 20 }, { days: 7, price: 35 }], d)), [35, 35, 55]);
  const put = (rentPacks) => call('PATCH', '/admin/products/' + lamp.id, { rentPacks }, boss);
  assert.equal((await put([{ days: 3, price: 20 }, { days: 3, price: 25 }])).status, 400);
  assert.equal((await put([{ days: 1, price: 20 }])).status, 400);
  assert.equal((await put([{ days: 3, price: 20 }])).status, 200);
  await call('PATCH', '/admin/products/' + lamp.id, { featured: true }, boss);
  assert.deepEqual((await call('GET', '/products/lamp')).body.rentPacks, [{ days: 3, price: 20 }]);
  assert.equal((await call('POST', '/orders/quote', order('rent', 2, 0))).body.subtotal, 40);
  const { body: o } = await call('POST', '/admin/orders', order('rent', 1, 70), boss);
  const move = async (id, n) => (await call('PATCH', `/admin/orders/${id}/return`, { rentTo: day(n) }, boss)).body.subtotal;
  await put([{ days: 3, price: 99 }]); // later price changes leave the order alone
  assert.equal(await move(o._id, 5), 30);
  const own = order('rent', 1, 65); own.items[0].price = 15; // agreed for the whole job
  const { body: a } = await call('POST', '/admin/orders', own, boss);
  assert.deepEqual([a.subtotal, await move(a._id, 6)], [15, 15]);
});
test('the server refuses a total it did not calculate', async () => {
  assert.equal((await call('POST', '/orders', order('buy', 1, 1))).status, 409);
  assert.equal(await Order.countDocuments(), 0);
});
test('overlapping rentals cannot exceed stock; separate dates can', async () => {
  assert.equal((await call('POST', '/orders', order('rent', 2, 160))).status, 201);
  assert.equal((await call('POST', '/orders', order('rent', 1, 80, { rentFrom: day(4), rentTo: day(6) }))).status, 409);
  assert.equal((await call('POST', '/orders', order('rent', 1, 80, { rentFrom: day(5), rentTo: day(7) }))).status, 201);
});
test('simultaneous buyers cannot oversell', async () => {
  const r = await Promise.all(Array.from({ length: 6 }, () => call('POST', '/orders', order('buy', 1, 100))));
  assert.equal(r.filter((x) => x.status === 201).length, 3);
  assert.equal((await Product.findById(lamp._id)).saleStock, 0);
});
test('courier adds the fee and needs an address', async () => {
  const c = order('buy', 1, 220, { fulfilment: 'courier' });
  assert.equal((await call('POST', '/orders', c)).status, 400);
  Object.assign(c.customer, { address: '12 Long Street, Some Town', pincode: '670001' });
  assert.equal((await call('POST', '/orders', c)).status, 201);
});
test('past dates and bad phones are refused', async () => {
  assert.equal((await call('POST', '/orders', order('rent', 1, 80, { rentFrom: day(-1), rentTo: day(1) }))).status, 409);
  const bad = order('buy', 1, 100); bad.customer.phone = '123';
  assert.equal((await call('POST', '/orders', bad)).status, 400);
});
test('tracking needs the matching phone and hides customer details', async () => {
  const { body } = await call('POST', '/orders', order('buy', 1, 100));
  assert.equal((await call('POST', '/orders/track', { code: body.code, phone: '9000000000' })).status, 404);
  const ok = await call('POST', '/orders/track', { code: body.code.toLowerCase(), phone: '9876543210' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.customer, undefined);
});
test('admin needs a login; cancelling once returns stock once', async () => {
  assert.equal((await call('GET', '/admin/orders')).status, 401);
  assert.equal((await call('GET', '/admin/orders', null, me.replace('customer=', 'admin='))).status, 401);
  assert.equal((await call('POST', '/admin/login', { username: 'boss', password: 'wrong' })).status, 401);
  const { cookie } = await call('POST', '/admin/login', { username: 'boss', password: 'test-only-pass' });
  await call('POST', '/orders', order('buy', 2, 200));
  const [o] = (await call('GET', '/admin/orders', null, cookie)).body.orders;
  assert.equal((await call('PATCH', `/admin/orders/${o._id}`, { status: 'cancelled' }, cookie)).status, 200);
  assert.equal((await call('PATCH', `/admin/orders/${o._id}`, { status: 'cancelled' }, cookie)).status, 409);
  assert.equal((await Product.findById(lamp._id)).saleStock, 3);
});
test('lights that are overdue stay unavailable', async () => {
  await Order.create({ code: 'X', fulfilment: 'pickup', status: 'handed_over', rentFrom: day(-5), rentTo: day(-2), items: [{ product: lamp._id, mode: 'rent', qty: 2 }] });
  assert.equal((await call('GET', `/products/lamp/availability?from=${day(0)}&to=${day(1)}`)).body.free, 0);
});

const form = (fields, bytes = '%PDF-1.4 test') => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  if (bytes) f.append('document', new Blob([bytes]), 'id.pdf');
  return fetch(base + '/account/register', { method: 'POST', body: f });
};
const person = { type: 'individual', name: 'New Person', email: 'New@Example.com', phone: '9123456780', documentType: 'Aadhaar', password: 'long-enough' };

test('ordering needs an account; prices do not', async () => {
  assert.equal((await call('POST', '/orders', order('buy', 1, 100), '')).status, 401);
  assert.equal((await call('POST', '/orders/quote', order('buy', 1, 100), '')).status, 200);
});
test('individuals and companies can register, with a document kept private in S3', async () => {
  assert.equal((await form(person, null)).status, 400);
  assert.equal((await form(person, '<html>not a document')).status, 400);
  assert.equal((await form({ ...person, type: 'company' })).status, 400);
  const r = await form(person);
  assert.equal(r.status, 201);
  assert.equal((await r.json()).passwordHash, undefined);
  assert.equal((await form(person)).status, 409);
  assert.equal((await form({ ...person, type: 'company', company: 'Test Events', email: 'b@example.com', documentType: 'GST certificate' })).status, 201);
  const c = await Customer.findOne({ email: 'new@example.com' });
  assert.ok(objects.has('/test-bucket/shop/documents/' + c.document.file));
  assert.equal((await call('GET', `/admin/customers/${c.id}/document`)).status, 401);
  assert.equal((await fetch(base.replace('/api', '/uploads/') + c.document.file)).status, 404);
  assert.match((await call('GET', `/admin/customers/${c.id}/document`, null, boss)).body, /^%PDF/);
  assert.equal((await call('POST', '/account/login', { email: 'NEW@example.com', password: 'long-enough' })).status, 200);
  assert.equal((await call('POST', '/account/login', { email: 'new@example.com', password: 'wrong' })).status, 401);
});
test('product photos go to S3 and are public', async () => {
  const f = new FormData();
  f.append('image', new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2])]), 'a.png');
  const { image } = await (await fetch(base + '/admin/upload', { method: 'POST', body: f, headers: { cookie: boss } })).json();
  assert.ok(objects.has('/test-bucket/shop/products/' + image.split('/').pop()));
  const r = await fetch(base.replace('/api', '') + image);
  assert.equal(r.status, 200);
  assert.equal((await r.arrayBuffer()).byteLength, 6);
});
test('a customer special price applies only to that customer', async () => {
  await call('PUT', `/admin/customers/${buyer.id}/prices`, [{ product: lamp.id, buyPrice: 80, rentPerDay: null }], boss);
  assert.equal((await call('POST', '/orders/quote', order('buy', 1, 0))).body.total, 80);
  assert.equal((await call('POST', '/orders/quote', order('rent', 1, 0))).body.subtotal, 30);
  assert.equal((await call('POST', '/orders/quote', order('buy', 1, 0), '')).body.total, 100);
});
test('a customer cannot set prices or discounts', async () => {
  const o = order('buy', 1, 1, { discount: 99 });
  o.items[0].price = 1;
  assert.equal((await call('POST', '/orders', o)).status, 409);
});
test('the shop can add orders with its own price, using the same stock', async () => {
  const o = order('buy', 2, 170, { discount: 10 });
  o.items[0].price = 90;
  const r = await call('POST', '/admin/orders', o, boss);
  assert.equal(r.status, 201);
  assert.equal(r.body.status, 'confirmed');
  assert.equal((await Product.findById(lamp._id)).saleStock, 1);
  assert.equal((await call('POST', '/admin/orders', order('buy', 2, 200), boss)).status, 409);
});
test('prices of an order can be edited until it is paid, and the invoice follows', async () => {
  const { body } = await call('POST', '/orders', order('rent', 2, 160));
  const o = await Order.findOne({ code: body.code });
  const edit = (price) => call('PATCH', `/admin/orders/${o.id}/prices`, { items: [{ product: lamp.id, mode: 'rent', price, deposit: 40 }], discount: 8, courierFee: 0 }, boss);
  assert.equal((await call('GET', `/account/orders/${body.code}/invoice`)).status, 404);
  const made = await Promise.all([1, 2].map(() => call('POST', `/admin/orders/${o.id}/invoice`, {}, boss)));
  assert.deepEqual(made.map((m) => m.body.invoice.number), ['INV-0001', 'INV-0001']);
  assert.equal((await edit(8)).body.total, 8 * 2 - 8 + 40);
  const page = await call('GET', `/account/orders/${body.code}/invoice`);
  assert.match(page.body, /INV-0001[\s\S]*rent for 3 days[\s\S]*₹48/);
  const other = await Customer.create({ type: 'individual', name: 'Other', email: 'o@example.com', phone: '9876543211', passwordHash: 'x' });
  assert.equal((await call('GET', `/account/orders/${body.code}/invoice`, null, 'customer=' + customerToken(other))).status, 404);
  assert.equal((await call('PATCH', `/admin/orders/${o.id}`, { paid: true }, boss)).status, 409);
  const close = (p) => call('POST', `/admin/orders/${o.id}/invoice/close`, { method: 'UPI', reference: 'UTR<1>', paidOn: today(), ...p }, boss);
  assert.equal((await close({ reference: ' ' })).status, 400);
  assert.equal((await close({ paidOn: day(1) })).status, 400);
  assert.equal((await call('GET', '/admin/invoices', undefined, boss)).body.total, 1);
  const closed = await close();
  assert.deepEqual([closed.body.paid, closed.body.invoice.payment.reference], [true, 'UTR<1>']);
  assert.equal((await close()).status, 409);
  assert.equal((await edit(5)).status, 409);
  assert.equal((await call('PATCH', `/admin/orders/${o.id}`, { paid: false }, boss)).status, 409);
  assert.match((await call('GET', `/account/orders/${body.code}/invoice`)).body, /UPI[\s\S]*Reference UTR&lt;1&gt;/);
  assert.equal((await call('GET', '/admin/invoices', undefined, boss)).body.total, 0);
  const again = await call('DELETE', `/admin/orders/${o.id}/invoice/close`, undefined, boss);
  assert.deepEqual([again.body.paid, again.body.invoice.closedAt], [false, undefined]);
  assert.equal((await edit(5)).status, 200);
});
test('the shop can save a new customer with an order, but not when the order fails', async () => {
  const make = (extra, who) => { const o = order('buy', 1, 100, extra); Object.assign(o.customer, who); return call('POST', '/admin/orders', o, boss); };
  const a = await make({ newCustomer: { company: '', email: '' } }, { name: 'First', phone: '9000000001' });
  const b = await make({ newCustomer: { company: 'Test Events', email: 'Hall@example.com' } }, { name: 'Second', phone: '9000000002' });
  assert.deepEqual([a.status, b.status], [201, 201]); // two people without a password, one without an email
  const c = await Customer.findById(b.body.customer.account);
  assert.deepEqual([c.type, c.email, b.body.customer.company], ['company', 'hall@example.com', 'Test Events']);
  assert.equal((await make({ newCustomer: { email: '' } }, { name: 'Third', phone: '9000000003' })).status, 201);
  const before = await Customer.countDocuments();
  assert.equal((await make({ newCustomer: { email: 'hall@example.com' } })).status, 409);
  assert.equal((await make({ newCustomer: {} })).status, 409); // sold out by now
  assert.equal(await Customer.countDocuments(), before);
  assert.equal((await call('POST', '/account/login', { email: 'hall@example.com', password: '' })).status, 401);
});
test('moving the return day changes the rent and what is free', async () => {
  const free = async (from, to) => (await call('GET', `/admin/stock?from=${day(from)}&to=${day(to)}`, undefined, boss)).body[lamp.id];
  const { body: o } = await call('POST', '/admin/orders', order('rent', 1, 80), boss);
  assert.deepEqual([await free(4, 4), await free(5, 6)], [1, 2]);
  const move = (rentTo, extra) => call('PATCH', `/admin/orders/${o._id}/return`, { rentTo, ...extra }, boss);
  assert.equal((await move(day(1))).status, 400);
  const r = await move(day(6));
  assert.deepEqual([r.body.days, r.body.subtotal, r.body.total], [5, 50, 100]);
  assert.equal(await free(5, 6), 1);
  assert.equal((await call('POST', '/admin/orders', order('rent', 2, 140, { rentFrom: day(7), rentTo: day(8) }), boss)).status, 201);
  const clash = await move(day(7));
  assert.deepEqual([clash.status, clash.body.clash], [409, true]);
  assert.equal((await move(day(7), { force: true })).body.days, 6);
  for (const status of ['ready', 'handed_over', 'completed']) await call('PATCH', '/admin/orders/' + o._id, { status }, boss);
  assert.equal((await Order.findById(o._id)).returnedOn, today());
  assert.equal((await move(day(8))).status, 409);
});
test('categories can be added, and removed only when empty', async () => {
  const c = await call('POST', '/admin/categories', { name: 'LED Pars', line: '', drawing: 'mh', image: '', onHome: true }, boss);
  assert.equal(c.body.slug, 'led-pars');
  await Product.updateOne({ _id: lamp._id }, { category: 'led-pars' });
  assert.equal((await call('GET', '/products?category=led-pars')).body[0].categoryName, 'LED Pars');
  assert.equal((await call('DELETE', '/admin/categories/' + c.body._id, undefined, boss)).status, 409);
  await Product.updateOne({ _id: lamp._id }, { category: 'mh' });
  assert.equal((await call('DELETE', '/admin/categories/' + c.body._id, undefined, boss)).status, 200);
});
test('a new password from the shop signs the customer out', async () => {
  assert.equal((await call('GET', '/account/me')).body.name, 'Test Person');
  await call('POST', `/admin/customers/${buyer.id}/password`, { password: 'another-one' }, boss);
  assert.equal((await call('GET', '/account/me')).body, null);
});

test('only published posts are public, and drafts can be published later', async () => {
  const draft = { title: 'Lights for a yard', summary: '', body: '## One', image: '', published: false };
  assert.equal((await call('POST', '/admin/posts', draft)).status, 401);
  const { body } = await call('POST', '/admin/posts', draft, boss);
  assert.equal((await call('GET', '/posts')).body.length, 0);
  assert.equal((await call('GET', '/posts/' + body.slug)).status, 404);
  await call('PATCH', '/admin/posts/' + body._id, { ...draft, published: true }, boss);
  assert.equal((await call('GET', '/posts/' + body.slug)).body.body, '## One');
  assert.equal((await call('GET', '/posts')).body[0].body, undefined);
  await call('DELETE', '/admin/posts/' + body._id, undefined, boss);
  assert.equal((await call('GET', '/posts')).body.length, 0);
});
test('photos of finished work are public only when shown, and deleted when taken off', async () => {
  const add = async () => {
    const f = new FormData();
    f.append('image', new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])]), 'a.jpg');
    return (await (await fetch(base + '/admin/upload', { method: 'POST', body: f, headers: { cookie: boss } })).json()).image;
  };
  const has = async (photo) => (await fetch(base.replace('/api', '') + photo)).status;
  const [a, b] = [await add(), await add()];
  const job = { title: 'House warming', kind: 'house', place: 'Kochi', photos: [a, b], published: false };
  assert.equal((await call('POST', '/admin/works', job)).status, 401);
  assert.equal((await call('POST', '/admin/works', { ...job, photos: [], published: true }, boss)).status, 400);
  assert.equal((await call('POST', '/admin/works', { ...job, photos: ['https://example.com/a.jpg'] }, boss)).status, 400);
  const { body } = await call('POST', '/admin/works', job, boss);
  assert.equal((await call('GET', '/works')).body.length, 0);
  await call('PATCH', '/admin/works/' + body._id, { ...job, photos: [b], published: true }, boss);
  assert.deepEqual((await call('GET', '/works')).body.map((w) => [w.title, w.photos]), [['House warming', [b]]]);
  assert.deepEqual([await has(a), await has(b)], [404, 200]);
  await call('DELETE', '/admin/works/' + body._id, undefined, boss);
  assert.equal((await call('GET', '/works')).body.length, 0);
  assert.equal(await has(b), 404);
});
test('owner details are saved and shown', async () => {
  const s = { shopName: 'Shop', phone: '', whatsapp: '', address: '', hours: '', gstin: '', courierFee: 120, email: '', ownerName: 'Test Owner', ownerRole: 'Owner', ownerAbout: 'About', ownerPhoto: '', city: 'Kochi' };
  assert.equal((await call('PUT', '/admin/settings', s, boss)).status, 200);
  assert.equal((await call('GET', '/settings')).body.ownerName, 'Test Owner');
  assert.equal((await call('GET', '/settings')).body.city, 'Kochi');
  assert.equal((await call('PUT', '/admin/settings', { ...s, ownerPhoto: 'javascript:alert(1)' }, boss)).status, 400);
});

test('the dashboard counts work, money, stock and sales', async () => {
  const sold = (await call('POST', '/orders', order('buy', 2, 200))).body.code;
  const rented = (await call('POST', '/orders', order('rent', 1, 80, { rentFrom: today(), rentTo: day(2) }))).body.code;
  const gone = (await call('POST', '/orders', order('buy', 1, 100))).body.code;
  const find = (code) => Order.findOne({ code });
  await call('PATCH', '/admin/orders/' + (await find(gone)).id, { status: 'cancelled' }, boss);
  assert.equal((await call('GET', '/admin/dashboard')).status, 401);
  let d = (await call('GET', '/admin/dashboard?period=7d', undefined, boss)).body;
  assert.deepEqual(d.now, { fresh: 2, toPack: 0, dueBack: 0, late: 0 });
  assert.deepEqual([d.sales.rent, d.sales.sale, d.sales.orders, d.sales.bars.length], [30, 200, 2, 7]);
  assert.equal(d.sales.bars[6].sale, 200);
  assert.deepEqual([d.week[0].out.length, d.week[2].back.length], [1, 1]);
  assert.equal(d.money.owed, 0); // nothing is owed until the shop confirms
  assert.equal(d.low[0].left, 1);
  assert.deepEqual([d.pending.returns.total, d.pending.orders.total, d.pending.invoices.total], [0, 2, 0]);

  const r = await find(rented);
  for (const status of ['confirmed', 'ready', 'handed_over']) await call('PATCH', '/admin/orders/' + r.id, { status }, boss);
  await call('PATCH', '/admin/orders/' + r.id, { paid: true }, boss);
  await call('POST', `/admin/orders/${r.id}/invoice`, {}, boss);
  const s = await find(sold);
  await call('PATCH', '/admin/orders/' + s.id, { status: 'confirmed' }, boss);
  await call('PATCH', `/admin/orders/${s.id}/prices`, { items: [], discount: 50, courierFee: 0 }, boss);
  d = (await call('GET', '/admin/dashboard?period=12m', undefined, boss)).body;
  assert.deepEqual(d.money, { owed: 150, owedOrders: 1, held: 50, heldOrders: 1 });
  assert.equal(d.sales.sale, 150);
  assert.equal(d.sales.bars.length, 12);
  assert.deepEqual([d.rental.out, d.rental.own], [1, 2]);
  assert.deepEqual([d.pending.returns.orders[0].code, d.pending.orders.orders[0].code, d.pending.invoices.orders[0].invoice], [rented, sold, 'INV-0001']);
  assert.equal((await call('GET', '/admin/orders?only=unpaid', undefined, boss)).body.total, d.money.owedOrders);
  assert.equal((await call('GET', '/admin/orders?only=deposits', undefined, boss)).body.total, d.money.heldOrders);

  await Order.updateOne({ code: rented }, { rentTo: day(-1) });
  assert.equal((await call('GET', '/admin/dashboard', undefined, boss)).body.now.late, 1);
  assert.equal((await call('GET', '/admin/orders?only=late', undefined, boss)).body.total, 1);
});
test('a sale is counted once, in the right period', async () => {
  const make = (days) => Order.collection.insertOne({ code: 'T' + days, customer: { name: 'A' }, status: 'completed', items: [], subtotal: 100, discount: 0, createdAt: new Date(Date.parse(day(-days) + 'T00:30:00+05:30')) });
  for (const n of [0, 6, 7, 13, 14]) await make(n);
  const { sales } = (await call('GET', '/admin/dashboard?period=7d', undefined, boss)).body;
  assert.deepEqual([sales.sale, sales.before, sales.bars[0].sale, sales.bars[6].sale], [200, 200, 100, 100]);
  const y = span('12m', '2026-12-27');
  assert.deepEqual([y.from, y.before, y.beforeEnd, y.end], ['2026-01-01', '2025-01-01', '2025-12-28', '2026-12-28']);
});
test('orders and invoices can be searched and filtered together', async () => {
  const make = (code, customer, extra) => Order.create({ code, customer: { name: 'A', phone: '9000000001', ...customer }, fulfilment: 'pickup', items: [{ name: 'Lamp', mode: extra.rentTo ? 'rent' : 'buy', qty: 1 }], total: 100, ...extra });
  const bill = (number, more) => ({ number, issuedAt: new Date(), ...more });
  await make('F1', { name: 'Hall (east)' }, { status: 'new' });
  await make('F2', { phone: '9876543210' }, { status: 'handed_over', rentFrom: day(-3), rentTo: day(-1), invoice: bill('INV-0101') });
  await make('F3', {}, { status: 'completed', paid: true, total: 40, invoice: bill('INV-0102', { closedAt: new Date(), payment: { method: 'UPI', reference: 'UTR777', paidOn: today() } }) });
  const old = await make('F4', {}, { status: 'cancelled', invoice: bill('INV-0103') });
  await Order.collection.updateOne({ _id: old._id }, { $set: { createdAt: new Date(day(-10) + 'T23:30:00+05:30') } });
  const get = async (path) => { const { body } = await call('GET', '/admin' + path, undefined, boss); return { ...body, codes: body.orders.map((o) => o.code).sort().join() }; };
  const all = await get('/orders');
  assert.deepEqual(all.counts, { all: 4, pending: 1, out: 1, completed: 1, cancelled: 1 });
  assert.equal(all.amount, 240); // cancelled orders bring in nothing
  for (const [q, codes] of [['q=hall+(EAST', 'F1'], ['q=%2B91+98765+43210', 'F2'], ['mode=rent', 'F2'], ['status=out&only=late&mode=rent', 'F2'], ['status=out&mode=buy', ''], ['only=unpaid', 'F2'], [`from=${day(-10)}&to=${day(-10)}`, 'F4'], [`from=${day(-9)}`, 'F1,F2,F3'], ['sort=return', 'F2'], ['q=.*', ''], ['status=pending&keep=' + old.id, 'F1,F4'], ['status=nonsense&limit=x&q[a]=1', 'F1,F2,F3,F4']]) {
    assert.equal((await get('/orders?' + q)).codes, codes, q);
  }
  assert.deepEqual((await get('/orders?mode=rent&status=pending')).counts, { all: 1, pending: 0, out: 1, completed: 0, cancelled: 0 });
  const some = await get('/orders?limit=2');
  assert.deepEqual([some.orders.length, some.total], [2, 4]);
  assert.deepEqual((await get('/invoices')).counts, { open: 1, closed: 1, cancelled: 1, all: 3 });
  for (const [q, codes] of [['', 'F2'], ['state=closed', 'F3'], ['state=all&q=utr777', 'F3'], ['state=all&method=UPI', 'F3'], ['state=all&q=INV-0103', 'F4'], [`state=all&to=${day(-1)}`, '']]) assert.equal((await get('/invoices?' + q)).codes, codes, q);
  assert.equal((await call('GET', '/admin/invoices')).status, 401);
});

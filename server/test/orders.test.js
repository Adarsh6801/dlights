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
  if (objects.has(key)) return res.end(objects.get(key));
  res.writeHead(404, { 'content-type': 'application/xml' }).end('<Error><Code>NoSuchKey</Code></Error>');
});
await new Promise((r) => s3.listen(0, '127.0.0.1', r));
Object.assign(process.env, { S3_BUCKET: 'test-bucket', S3_ENDPOINT: `http://127.0.0.1:${s3.address().port}`, AWS_ACCESS_KEY_ID: 'test', AWS_SECRET_ACCESS_KEY: 'test', AWS_REGION: 'ap-south-1' });
const { createApp } = await import('../src/app.js');
const { customerToken } = await import('../src/accounts.js');
const { Product, Order, Admin, Settings, Customer, Category, Post, addFirstCategories } = await import('../src/models.js');
const { today } = await import('../src/orders.js');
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
  await Promise.all([Product, Order, Admin, Settings, Customer, Category, Post].map((m) => m.deleteMany({})));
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
  const [o] = (await call('GET', '/admin/orders', null, cookie)).body;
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
  assert.ok(objects.has('/test-bucket/documents/' + c.document.file));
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
  assert.ok(objects.has('/test-bucket/products/' + image.split('/').pop()));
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
  assert.equal((await edit(8)).body.total, 8 * 2 * 3 - 8 + 40);
  const page = await call('GET', `/account/orders/${body.code}/invoice`);
  assert.match(page.body, /INV-0001[\s\S]*₹80/);
  const other = await Customer.create({ type: 'individual', name: 'Other', email: 'o@example.com', phone: '9876543211', passwordHash: 'x' });
  assert.equal((await call('GET', `/account/orders/${body.code}/invoice`, null, 'customer=' + customerToken(other))).status, 404);
  await call('PATCH', `/admin/orders/${o.id}`, { paid: true }, boss);
  assert.equal((await edit(5)).status, 409);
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

  const r = await find(rented);
  for (const status of ['confirmed', 'ready', 'handed_over']) await call('PATCH', '/admin/orders/' + r.id, { status }, boss);
  await call('PATCH', '/admin/orders/' + r.id, { paid: true }, boss);
  const s = await find(sold);
  await call('PATCH', '/admin/orders/' + s.id, { status: 'confirmed' }, boss);
  await call('PATCH', `/admin/orders/${s.id}/prices`, { items: [], discount: 50, courierFee: 0 }, boss);
  d = (await call('GET', '/admin/dashboard?period=12m', undefined, boss)).body;
  assert.deepEqual(d.money, { owed: 150, owedOrders: 1, held: 50, heldOrders: 1 });
  assert.equal(d.sales.sale, 150);
  assert.equal(d.sales.bars.length, 12);
  assert.deepEqual([d.rental.out, d.rental.own], [1, 2]);
  assert.equal((await call('GET', '/admin/orders?status=unpaid', undefined, boss)).body.length, d.money.owedOrders);
  assert.equal((await call('GET', '/admin/orders?status=deposits', undefined, boss)).body.length, d.money.heldOrders);

  await Order.updateOne({ code: rented }, { rentTo: day(-1) });
  assert.equal((await call('GET', '/admin/dashboard', undefined, boss)).body.now.late, 1);
  assert.equal((await call('GET', '/admin/orders?status=late', undefined, boss)).body.length, 1);
});
test('a sale is counted once, in the right period', async () => {
  const make = (days) => Order.collection.insertOne({ code: 'T' + days, customer: { name: 'A' }, status: 'completed', items: [], subtotal: 100, discount: 0, createdAt: new Date(Date.parse(day(-days) + 'T00:30:00+05:30')) });
  for (const n of [0, 6, 7, 13, 14]) await make(n);
  const { sales } = (await call('GET', '/admin/dashboard?period=7d', undefined, boss)).body;
  assert.deepEqual([sales.sale, sales.before, sales.bars[0].sale, sales.bars[6].sale], [200, 200, 100, 100]);
  const y = span('12m', '2026-12-27');
  assert.deepEqual([y.from, y.before, y.beforeEnd, y.end], ['2026-01-01', '2025-01-01', '2025-12-28', '2026-12-28']);
});

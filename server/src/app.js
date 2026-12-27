import { pipeline } from 'node:stream/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { z } from 'zod';
import { serverDir } from './env.js';
import { Product, Order, Settings, Admin, Category, Customer, Post, Work, DRAWINGS, PAY_METHODS, STATUSES, WORK_KINDS, getSettings } from './models.js';
import { listInvoices, listOrders } from './lists.js';
import { HttpError, changeReturn, checkDates, closeInvoice, editPrices, freeToRent, issueInvoice, moveOrder, placeOrder, quote, reopenInvoice, today } from './orders.js';
import { accountRoutes, email, id, limiter, needCustomer, newPassword, phone, readCustomer, text } from './accounts.js';
import { PERIODS, dashboard } from './dashboard.js';
import { sendInvoice } from './invoice.js';
import { fileType, open, remove, save } from './storage.js';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d), 'Invalid date');
const rupees = z.number().int().min(0).max(10_000_000);

const cartSchema = z.object({
  items: z.array(z.object({ product: id, mode: z.enum(['buy', 'rent']), qty: z.number().int().min(1).max(500) })).min(1, 'Your cart is empty.').max(50),
  fulfilment: z.enum(['pickup', 'courier']),
  rentFrom: date.nullish(),
  rentTo: date.nullish(),
});
const needAddress = (o, ctx) => {
  if (o.fulfilment !== 'courier') return;
  if (o.customer.address.length < 10) ctx.addIssue({ code: 'custom', message: 'Enter the full delivery address.' });
  if (!/^[1-9]\d{5}$/.test(o.customer.pincode)) ctx.addIssue({ code: 'custom', message: 'Enter a 6-digit PIN code.' });
};
const orderBase = cartSchema.extend({
  expectedTotal: rupees,
  customer: z.object({
    name: text(80).min(2, 'Enter your name.'),
    phone,
    address: text(400).default(''),
    pincode: text(6).default(''),
    note: text(500).default(''),
  }),
});
const orderSchema = orderBase.superRefine(needAddress);
// The shop's own orders may carry agreed prices
const shopCart = cartSchema.extend({
  items: z.array(cartSchema.shape.items.element.extend({ price: rupees.nullish() })).min(1, 'Add at least one product.').max(50),
  discount: rupees.default(0),
  courierFee: rupees.nullish(),
  account: id.nullish(),
});
const shopOrder = orderBase.extend({
  ...shopCart.shape,
  // someone not on the customer list yet; the rest of their details are in `customer`
  newCustomer: z.object({ company: text(120).default(''), email: z.union([z.literal('').transform(() => undefined), email]).optional() }).nullish(),
}).superRefine(needAddress);
const paymentSchema = z.object({
  method: z.enum(PAY_METHODS, 'Choose how it was paid.'),
  reference: text(80), paidOn: date, note: text(300).default(''),
}).refine((p) => p.method === 'Cash' || p.reference, 'Enter the reference ID of the payment.');
const image = z.string().regex(/^(\/(uploads|renders)\/[\w-]+\.(jpg|png|webp))?$/);
const settingsSchema = z.object({
  shopName: text(60).min(1, 'Enter the shop name.'),
  phone: text(20), whatsapp: text(20), address: text(300), city: text(60).default(''), hours: text(120), gstin: text(15), courierFee: rupees,
  email: z.union([z.literal(''), z.email('Enter a valid email address.').max(200)]),
  ownerName: text(80), ownerRole: text(80), ownerAbout: text(2000), ownerPhoto: image,
});
const postSchema = z.object({
  title: text(140).min(3, 'Enter a title.'),
  summary: text(300), body: text(30000), image, published: z.boolean(),
});
const workSchema = z.object({
  title: text(100).min(3, 'Enter a name for the job.'),
  kind: z.enum(WORK_KINDS), place: text(80),
  photos: z.array(z.string().regex(/^\/uploads\/[\w-]+\.(jpg|png|webp)$/)).max(30, 'A job can have up to 30 photos.'),
  published: z.boolean(),
}).refine((w) => !w.published || w.photos.length, 'Add at least one photo first.');
const categorySchema = z.object({
  name: text(60).min(2, 'Enter a category name.'),
  line: text(200), drawing: z.enum(DRAWINGS), image, onHome: z.boolean(),
});
const productSchema = z.object({
  name: text(120).min(2, 'Enter a product name.'),
  category: text(80).min(1, 'Choose a category.'),
  description: text(2000),
  specs: z.array(z.object({ label: text(60).min(1), value: text(120).min(1) })).max(20),
  colours: z.array(z.string().regex(/^#[\da-f]{6}$/i)).min(1).max(8).optional(),
  image,
  buyPrice: rupees.nullable(),
  rentPerDay: rupees.nullable(),
  rentPacks: z.array(z.object({ days: z.number().int().min(2, 'A set price is for 2 days or more.').max(60, 'A set price can be for up to 60 days.'), price: rupees.min(1, 'Enter the price for the set days.') })).max(6)
    .refine((k) => new Set(k.map((x) => x.days)).size === k.length, 'Two set prices are for the same number of days.').transform((k) => k.sort((a, b) => a.days - b.days)).optional(),
  deposit: rupees,
  saleStock: rupees,
  rentStock: rupees,
  featured: z.boolean(),
  active: z.boolean(),
});

async function freeSlug(Model, name) {
  const base = name.toLowerCase().replace(/[^a-z\d]+/g, '-').replace(/^-|-$/g, '') || 'item';
  let slug = base;
  for (let n = 2; await Model.exists({ slug }); n++) slug = `${base}-${n}`;
  return slug;
}

/** Adds what the shop needs to show: the category's name and drawing. */
async function withCategory(products) {
  const all = new Map((await Category.find().lean()).map((c) => [c.slug, c]));
  return products.map((p) => ({ ...p, categoryName: all.get(p.category)?.name || '', drawing: all.get(p.category)?.drawing || 'accessory' }));
}
async function checkCategory(slug) {
  if (slug && !(await Category.exists({ slug }))) throw new HttpError(400, 'That category no longer exists.');
}
async function sendFile(res, file) {
  if (!file) throw new HttpError(404, 'File not found.');
  res.type(file.type).set('X-Content-Type-Options', 'nosniff');
  await pipeline(file.stream, res).catch((e) => { if (e.code !== 'ERR_STREAM_PREMATURE_CLOSE') throw e; });
}

export function createApp() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is missing. Run "npm run setup" first.');
  const app = express();
  app.set('trust proxy', 'loopback');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.get('/uploads/:name', async (req, res) => {
    const file = await open('products', req.params.name);
    if (file) res.set('Cache-Control', 'public, max-age=31536000, immutable');
    await sendFile(res, file);
  });

  const api = express.Router();
  app.use('/api', api);
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });
  api.use(['/account', '/orders'], readCustomer);
  api.use('/account', accountRoutes(upload, publicOrder));

  /* ---------- Shop ---------- */
  api.get('/settings', async (req, res) => {
    const { invoiceSeq, ...shop } = await getSettings();
    res.json(shop);
  });
  api.get('/categories', async (req, res) => res.json(await Category.find().sort({ createdAt: 1, _id: 1 }).lean()));

  api.get('/products', async (req, res) => {
    const f = { active: true };
    if (typeof req.query.category === 'string' && req.query.category) f.category = req.query.category;
    if (req.query.mode === 'rent') f.rentPerDay = { $ne: null };
    if (req.query.mode === 'buy') f.buyPrice = { $ne: null };
    if (req.query.featured) f.featured = true;
    if (typeof req.query.q === 'string' && req.query.q.trim()) {
      const safe = req.query.q.trim().slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      f.$or = [{ name: { $regex: safe, $options: 'i' } }, { description: { $regex: safe, $options: 'i' } }];
    }
    res.json(await withCategory(await Product.find(f).sort({ featured: -1, createdAt: 1 }).lean()));
  });

  const card = '-body';
  api.get('/posts', async (req, res) => res.json(await Post.find({ published: true }).select(card).sort({ publishedAt: -1 }).limit(200).lean()));
  api.get('/posts/:slug', async (req, res) => {
    const p = await Post.findOne({ slug: String(req.params.slug), published: true }).lean();
    if (!p) throw new HttpError(404, 'Post not found.');
    res.json(p);
  });

  api.get('/works', async (req, res) => res.json(await Work.find({ published: true }).sort({ createdAt: -1 }).limit(200).lean()));

  const activeProduct = async (slug) => {
    const p = await Product.findOne({ slug: String(slug), active: true }).lean();
    if (!p) throw new HttpError(404, 'Product not found.');
    return (await withCategory([p]))[0];
  };
  api.get('/products/:slug', async (req, res) => res.json(await activeProduct(req.params.slug)));
  api.get('/products/:slug/availability', async (req, res) => {
    const { from, to } = z.object({ from: date, to: date }).parse(req.query);
    checkDates(from, to);
    res.json({ free: await freeToRent(await activeProduct(req.params.slug), from, to) });
  });

  api.post('/orders/quote', async (req, res) => res.json(await quote(cartSchema.parse(req.body), { customer: req.customer })));
  api.post('/orders', needCustomer, limiter(20, 60, (req) => req.customer.id), async (req, res) => {
    const o = await placeOrder(orderSchema.parse(req.body), { customer: req.customer });
    res.status(201).json(publicOrder(o));
  });
  api.post('/orders/track', limiter(30, 15), async (req, res) => {
    const input = z.object({ code: text(20).toUpperCase(), phone }).parse(req.body);
    const o = await Order.findOne({ code: input.code, 'customer.phone': input.phone });
    if (!o) throw new HttpError(404, 'No order matches that number and phone.');
    res.json(publicOrder(o));
  });

  /* ---------- Admin ---------- */
  const cookie = { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/api/admin' };
  const admin = express.Router();
  api.use('/admin', admin);

  const dummyHash = bcrypt.hashSync(randomUUID(), 10);
  admin.post('/login', limiter(10, 15), async (req, res) => {
    const { username, password } = z.object({ username: z.string().max(60), password: z.string().max(200) }).parse(req.body);
    const user = await Admin.findOne({ username });
    const ok = await bcrypt.compare(password, user?.passwordHash || dummyHash);
    if (!user || !ok) throw new HttpError(401, 'Wrong username or password.');
    res.cookie('admin', jwt.sign({ sub: user.id, role: 'admin' }, secret, { expiresIn: '7d' }), { ...cookie, maxAge: 7 * 86400000 });
    res.json({ username: user.username });
  });
  admin.post('/logout', (req, res) => { res.clearCookie('admin', cookie); res.json({ ok: true }); });

  admin.use(async (req, res, next) => {
    let user;
    try {
      const t = jwt.verify(req.cookies.admin || '', secret, { algorithms: ['HS256'] });
      if (t.role === 'admin') user = await Admin.findById(t.sub);
    } catch { /* signed out */ }
    if (!user) throw new HttpError(401, 'Please sign in.');
    req.admin = user;
    next();
  });

  admin.get('/me', (req, res) => res.json({ username: req.admin.username }));
  admin.post('/password', limiter(10, 15), async (req, res) => {
    const { current, next } = z.object({ current: z.string().max(200), next: z.string().min(10, 'Use at least 10 characters.').max(72) }).parse(req.body);
    if (!(await bcrypt.compare(current, req.admin.passwordHash))) throw new HttpError(400, 'Current password is wrong.');
    req.admin.passwordHash = await bcrypt.hash(next, 10);
    await req.admin.save();
    res.json({ ok: true });
  });

  admin.get('/dashboard', async (req, res) => res.json(await dashboard(z.enum(PERIODS).catch('30d').parse(req.query.period))));
  admin.get('/orders', async (req, res) => res.json(await listOrders(req.query)));
  admin.get('/invoices', async (req, res) => res.json(await listInvoices(req.query)));
  admin.patch('/orders/:id', async (req, res) => {
    const oid = id.parse(req.params.id);
    const body = z.object({ status: z.enum(STATUSES).optional(), paid: z.boolean().optional(), depositReturned: z.boolean().optional() }).parse(req.body);
    const { status, ...flags } = body;
    if (flags.paid !== undefined) {
      const { invoice } = (await Order.findById(oid).select('invoice').lean()) || {};
      if (invoice?.closedAt) throw new HttpError(409, 'The invoice is closed. Reopen it to change the payment.');
      if (invoice?.number && flags.paid) throw new HttpError(409, 'Close the invoice to mark this order paid.');
    }
    if (status) await moveOrder(oid, status);
    const o = await Order.findByIdAndUpdate(oid, { $set: flags }, { returnDocument: 'after' }).lean();
    if (!o) throw new HttpError(404, 'Order not found.');
    res.json(o);
  });

  const shopWho = async (account) => {
    const customer = account ? await Customer.findById(account) : null;
    if (account && !customer) throw new HttpError(404, 'Customer not found.');
    return { customer, byShop: true };
  };
  admin.post('/orders/quote', async (req, res) => {
    const input = shopCart.parse(req.body);
    res.json(await quote(input, await shopWho(input.account)));
  });
  admin.post('/orders', async (req, res) => {
    const input = shopOrder.parse(req.body);
    if (!input.newCustomer || input.account) return res.status(201).json(await placeOrder(input, await shopWho(input.account)));
    const { name, phone, address, pincode } = input.customer, { company, email } = input.newCustomer;
    let customer;
    try { customer = await Customer.create({ type: company ? 'company' : 'individual', name, phone, address, pincode, company, email }); }
    catch (e) { throw e.code === 11000 ? new HttpError(409, 'A customer with this email is already saved. Choose them under Existing customer.') : e; }
    try { res.status(201).json(await placeOrder(input, { customer, byShop: true })); }
    catch (e) { await customer.deleteOne(); throw e; }
  });
  // what can be rented on every day from one date to another
  admin.get('/stock', async (req, res) => {
    const { from, to } = z.object({ from: date, to: date }).parse(req.query);
    checkDates(from, to, true);
    const products = await Product.find({ rentPerDay: { $ne: null } }).select('rentStock').lean();
    res.json(Object.fromEntries(await Promise.all(products.map(async (p) => [p._id, await freeToRent(p, from, to)]))));
  });
  admin.patch('/orders/:id/return', async (req, res) => {
    const { rentTo, force } = z.object({ rentTo: date, force: z.boolean().default(false) }).parse(req.body);
    res.json(await changeReturn(id.parse(req.params.id), rentTo, force));
  });
  admin.patch('/orders/:id/prices', async (req, res) => {
    const body = z.object({
      items: z.array(z.object({ product: id, mode: z.enum(['buy', 'rent']), price: rupees, deposit: rupees })).max(50),
      discount: rupees, courierFee: rupees,
    }).parse(req.body);
    res.json(await editPrices(id.parse(req.params.id), body));
  });
  admin.post('/orders/:id/invoice', async (req, res) => res.json(await issueInvoice(id.parse(req.params.id))));
  admin.post('/orders/:id/invoice/close', async (req, res) => res.json(await closeInvoice(id.parse(req.params.id), paymentSchema.parse(req.body))));
  admin.delete('/orders/:id/invoice/close', async (req, res) => res.json(await reopenInvoice(id.parse(req.params.id))));
  admin.get('/orders/:id/invoice', async (req, res) => {
    const o = await Order.findById(id.parse(req.params.id)).lean();
    if (!o?.invoice?.number) throw new HttpError(404, 'Create the invoice first.');
    await sendInvoice(res, o);
  });

  admin.get('/customers', async (req, res) => res.json(await Customer.find().select('-passwordHash -session -document.file').sort({ createdAt: -1 }).limit(1000).lean()));
  admin.get('/customers/:id/document', async (req, res) => {
    const c = await Customer.findById(id.parse(req.params.id)).lean();
    res.set('Cache-Control', 'private, no-store');
    await sendFile(res, c?.document?.file ? await open('documents', c.document.file) : null);
  });
  admin.put('/customers/:id/prices', async (req, res) => {
    const prices = z.array(z.object({ product: id, buyPrice: rupees.nullable(), rentPerDay: rupees.nullable() })).max(500).parse(req.body);
    const c = await Customer.findByIdAndUpdate(id.parse(req.params.id), { prices: prices.filter((p) => p.buyPrice != null || p.rentPerDay != null) }, { returnDocument: 'after' });
    if (!c) throw new HttpError(404, 'Customer not found.');
    res.json({ prices: c.prices });
  });
  admin.post('/customers/:id/password', async (req, res) => {
    const { password } = z.object({ password: newPassword }).parse(req.body);
    const c = await Customer.findByIdAndUpdate(id.parse(req.params.id), { passwordHash: await bcrypt.hash(password, 10), $inc: { session: 1 } });
    if (!c) throw new HttpError(404, 'Customer not found.');
    res.json({ ok: true });
  });

  admin.get('/posts', async (req, res) => res.json(await Post.find().sort({ createdAt: -1 }).lean()));
  admin.post('/posts', async (req, res) => {
    const p = postSchema.parse(req.body);
    res.status(201).json(await Post.create({ ...p, slug: await freeSlug(Post, p.title), publishedAt: p.published ? new Date() : null }));
  });
  admin.patch('/posts/:id', async (req, res) => {
    const p = await Post.findById(id.parse(req.params.id));
    if (!p) throw new HttpError(404, 'Post not found.');
    p.set(postSchema.parse(req.body));
    if (p.published) p.publishedAt ??= new Date();
    res.json(await p.save());
  });
  admin.delete('/posts/:id', async (req, res) => {
    await Post.findByIdAndDelete(id.parse(req.params.id));
    res.json({ ok: true });
  });

  // photos are used by one job only, so those taken off it are deleted
  const dropPhotos = (list) => Promise.all(list.map((p) => remove('products', path.basename(p)).catch((e) => console.error('Photo not deleted:', e.message))));
  admin.get('/works', async (req, res) => res.json(await Work.find().sort({ createdAt: -1 }).lean()));
  admin.post('/works', async (req, res) => res.status(201).json(await Work.create(workSchema.parse(req.body))));
  admin.patch('/works/:id', async (req, res) => {
    const change = workSchema.parse(req.body);
    const old = await Work.findByIdAndUpdate(id.parse(req.params.id), change).lean();
    if (!old) throw new HttpError(404, 'Job not found.');
    await dropPhotos(old.photos.filter((p) => !change.photos.includes(p)));
    res.json({ ...old, ...change });
  });
  admin.delete('/works/:id', async (req, res) => {
    const old = await Work.findByIdAndDelete(id.parse(req.params.id)).lean();
    if (old) await dropPhotos(old.photos);
    res.json({ ok: true });
  });

  admin.post('/categories', async (req, res) => {
    const c = categorySchema.parse(req.body);
    res.status(201).json(await Category.create({ ...c, slug: await freeSlug(Category, c.name) }));
  });
  admin.patch('/categories/:id', async (req, res) => {
    const c = await Category.findByIdAndUpdate(id.parse(req.params.id), categorySchema.parse(req.body), { returnDocument: 'after' });
    if (!c) throw new HttpError(404, 'Category not found.');
    res.json(c);
  });
  admin.delete('/categories/:id', async (req, res) => {
    const c = await Category.findById(id.parse(req.params.id));
    if (!c) throw new HttpError(404, 'Category not found.');
    const used = await Product.countDocuments({ category: c.slug });
    if (used) throw new HttpError(409, `Move its ${used} ${used === 1 ? 'product' : 'products'} to another category first.`);
    await c.deleteOne();
    res.json({ ok: true });
  });

  admin.get('/products', async (req, res) => res.json(await Product.find().sort({ createdAt: 1 }).lean()));
  admin.post('/products', async (req, res) => {
    const p = productSchema.parse(req.body);
    await checkCategory(p.category);
    res.status(201).json(await Product.create({ ...p, slug: await freeSlug(Product, p.name) }));
  });
  admin.patch('/products/:id', async (req, res) => {
    const change = productSchema.partial().parse(req.body);
    await checkCategory(change.category);
    const p = await Product.findByIdAndUpdate(id.parse(req.params.id), change, { returnDocument: 'after' }).lean();
    if (!p) throw new HttpError(404, 'Product not found.');
    res.json(p);
  });
  admin.post('/upload', upload.single('image'), async (req, res) => {
    const ext = req.file && fileType(req.file.buffer);
    if (!ext || ext === 'pdf') throw new HttpError(400, 'Choose a JPG, PNG or WebP photo.');
    res.status(201).json({ image: `/uploads/${await save('products', req.file.buffer, ext)}` });
  });
  admin.put('/settings', async (req, res) => {
    res.json(await Settings.findByIdAndUpdate('shop', settingsSchema.parse(req.body), { upsert: true, returnDocument: 'after' }).lean());
  });

  api.use((req, res) => res.status(404).json({ error: 'Not found.' }));

  // In production the built admin panel is served from the API at /admin
  const dist = path.join(serverDir, '..', 'admin', 'dist');
  if (existsSync(dist)) app.use('/admin', express.static(dist));

  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof z.ZodError) return res.status(400).json({ error: err.issues[0].message });
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, ...err.extra });
    if (err instanceof multer.MulterError) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'The file must be under 10 MB.' : err.message });
    if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: 'Bad request.' });
    console.error(err);
    res.status(500).json({ error: mongoose.connection.readyState === 1 ? 'Something went wrong. Please try again.' : 'The shop database is offline.' });
  });
  return app;
}

function publicOrder(o) {
  const { code, fulfilment, rentFrom, rentTo, days, items, subtotal, discount, courierFee, depositTotal, total, status, paid, createdAt, invoice } = o.toObject();
  return { code, fulfilment, rentFrom, rentTo, days, items, subtotal, discount, courierFee, depositTotal, total, status, paid, createdAt, invoice: invoice?.number || null };
}

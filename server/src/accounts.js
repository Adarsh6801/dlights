import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { Customer, Order } from './models.js';
import { HttpError } from './orders.js';
import { sendInvoice } from './invoice.js';
import { fileType, remove, save } from './storage.js';

export const text = (max) => z.string().trim().max(max);
export const id = z.string().regex(/^[a-f\d]{24}$/, 'Invalid id');
export const phone = z.string().transform((s) => s.replace(/[\s()-]/g, '').replace(/^(\+91|0)(?=\d{10}$)/, ''))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number.'));
export const newPassword = z.string().min(8, 'Use at least 8 characters for the password.').refine((p) => Buffer.byteLength(p) <= 72, 'That password is too long.');
export const DOCUMENTS = ['Aadhaar', 'Driving licence', 'PAN card', 'Voter ID', 'Passport', 'GST certificate', 'Company registration', 'Other'];
export const limiter = (limit, minutes, keyGenerator) => rateLimit({
  windowMs: minutes * 60000, limit, standardHeaders: true, legacyHeaders: false, ...(keyGenerator && { keyGenerator }),
  message: { error: 'Too many attempts. Please wait a few minutes.' },
});

export const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address.').max(200));
const signup = z.object({
  type: z.enum(['individual', 'company']),
  name: text(80).min(2, 'Enter the full name.'),
  company: text(120).default(''),
  email, phone,
  documentType: z.enum(DOCUMENTS, 'Choose the type of document.'),
  password: newPassword,
}).refine((c) => c.type === 'individual' || c.company.length >= 2, 'Enter the company name.');

const secret = () => process.env.JWT_SECRET;
const cookie = () => ({ httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/api' });
export const customerToken = (c) => jwt.sign({ sub: String(c._id), role: 'customer', v: c.session }, secret(), { expiresIn: '30d' });
const signIn = (res, c) => res.cookie('customer', customerToken(c), { ...cookie(), maxAge: 30 * 86400000 });
const mine = (c) => ({ type: c.type, name: c.name, company: c.company, email: c.email, phone: c.phone, prices: c.prices });

/** Fills req.customer when someone is signed in. */
export async function readCustomer(req, res, next) {
  try {
    const t = jwt.verify(req.cookies.customer || '', secret(), { algorithms: ['HS256'] });
    if (t.role === 'customer') req.customer = await Customer.findOne({ _id: t.sub, session: t.v });
  } catch { /* not signed in */ }
  next();
}
export function needCustomer(req, res, next) {
  if (!req.customer) throw new HttpError(401, 'Please sign in to place an order.', { signIn: true });
  next();
}

export function accountRoutes(upload, publicOrder) {
  const r = express.Router();
  const dummy = bcrypt.hashSync('nobody', 10);

  r.post('/register', limiter(20, 60), upload.single('document'), async (req, res) => {
    const { password, documentType, ...c } = signup.parse(req.body);
    const ext = req.file && fileType(req.file.buffer);
    if (!ext) throw new HttpError(400, 'Add your document as a photo (JPG, PNG, WebP) or PDF.');
    const taken = new HttpError(409, 'An account with this email already exists. Please sign in.');
    if (await Customer.exists({ email: c.email })) throw taken;
    const passwordHash = await bcrypt.hash(password, 10);
    const file = await save('documents', req.file.buffer, ext);
    let customer;
    try {
      customer = await Customer.create({ ...c, company: c.type === 'company' ? c.company : '', passwordHash, document: { type: documentType, file } });
    } catch (e) {
      await remove('documents', file).catch(() => {});
      throw e.code === 11000 ? taken : e;
    }
    signIn(res, customer);
    res.status(201).json(mine(customer));
  });
  r.post('/login', limiter(15, 15), async (req, res) => {
    const body = z.object({ email: z.string().max(200), password: z.string().max(200) }).parse(req.body);
    const c = await Customer.findOne({ email: body.email.trim().toLowerCase() });
    const ok = await bcrypt.compare(body.password, c?.passwordHash || dummy);
    if (!c || !ok) throw new HttpError(401, 'Wrong email or password.');
    signIn(res, c);
    res.json(mine(c));
  });
  r.post('/logout', (req, res) => { res.clearCookie('customer', cookie()); res.json({ ok: true }); });
  r.get('/me', (req, res) => res.json(req.customer ? mine(req.customer) : null));

  r.use(needCustomer);
  r.get('/orders', async (req, res) => {
    const orders = await Order.find({ 'customer.account': req.customer._id }).sort({ createdAt: -1 }).limit(100);
    res.json(orders.map(publicOrder));
  });
  r.get('/orders/:code/invoice', async (req, res) => {
    const o = await Order.findOne({ code: String(req.params.code), 'customer.account': req.customer._id }).lean();
    if (!o?.invoice?.number) throw new HttpError(404, 'There is no invoice for this order yet.');
    await sendInvoice(res, o);
  });
  return r;
}

import mongoose from 'mongoose';
const { Schema, model } = mongoose;

export const DRAWINGS = ['mala', 'serial', 'mh', 'accessory', 'led', 'electronics']; // stock photos for things without their own
export const STATUSES = ['new', 'confirmed', 'ready', 'handed_over', 'completed', 'cancelled'];

const money = { type: Number, min: 0 };

// Products point to a category by its slug, which never changes.
export const Category = model('Category', new Schema({
  name: { type: String, required: true },
  slug: { type: String, required: true, unique: true },
  line: { type: String, default: '' },
  drawing: { type: String, enum: DRAWINGS, default: 'mala' }, // stock photo, used until one is uploaded
  image: { type: String, default: '' },
  onHome: { type: Boolean, default: true },
}, { timestamps: true }));

export async function addFirstCategories() {
  if (await Category.exists({})) return;
  await Category.insertMany([
    { slug: 'mala', drawing: 'mala', name: 'Mala bulbs', line: 'Big round bulbs on a heavy cable, for yards, lanes and house fronts.' },
    { slug: 'serial', drawing: 'serial', name: 'Serial sets', line: 'Small blinking lamps with a pattern controller, for eaves, trees and stages.' },
    { slug: 'mh', drawing: 'mh', name: 'MH lamps', line: 'Metal halide floodlights that light a whole ground.' },
    { slug: 'accessory', drawing: 'accessory', name: 'Cables and extras', line: 'Reels, holders and spares.', onHome: false },
    { slug: 'electronics', drawing: 'electronics', name: 'Electronics', line: 'LED bulbs, extension boards and everyday electricals.' },
  ]);
}

export const Post = model('Post', new Schema({
  title: { type: String, required: true },
  slug: { type: String, required: true, unique: true },
  summary: { type: String, default: '' },
  body: { type: String, default: '' }, // plain text with ## headings, - lists and **bold**
  image: { type: String, default: '' },
  published: { type: Boolean, default: false },
  publishedAt: { type: Date, default: null },
}, { timestamps: true }));

export const Customer = model('Customer', new Schema({
  type: { type: String, enum: ['individual', 'company'], required: true },
  name: { type: String, required: true }, // the contact person, for a company
  company: { type: String, default: '' },
  email: { type: String, required: true, unique: true },
  phone: { type: String, required: true },
  passwordHash: { type: String, required: true },
  session: { type: Number, default: 1 }, // raised to sign the customer out everywhere
  document: { type: { type: String }, file: String },
  // special prices for this customer; null means the usual price
  prices: [{ _id: false, product: { type: Schema.Types.ObjectId, ref: 'Product' }, buyPrice: Number, rentPerDay: Number }],
}, { timestamps: true }));

export const Product = model('Product', new Schema({
  name: { type: String, required: true },
  slug: { type: String, required: true, unique: true },
  category: { type: String, required: true },
  description: { type: String, default: '' },
  specs: [{ _id: false, label: String, value: String }],
  colours: { type: [String], default: ['#ffc861'] },
  image: { type: String, default: '' },
  // null means the product is not offered that way
  buyPrice: { ...money, default: null },
  rentPerDay: { ...money, default: null },
  deposit: { ...money, default: 0 },
  saleStock: { ...money, default: 0 }, // pieces left to sell
  rentStock: { ...money, default: 0 }, // pieces owned for renting
  featured: { type: Boolean, default: false },
  active: { type: Boolean, default: true },
}, { timestamps: true }));

export const Order = model('Order', new Schema({
  code: { type: String, unique: true, required: true },
  customer: {
    account: { type: Schema.Types.ObjectId, ref: 'Customer', default: null, index: true }, // null for a walk-in
    company: String, name: String, email: String, phone: String, address: String, pincode: String, note: String,
  },
  fulfilment: { type: String, enum: ['pickup', 'courier'], required: true },
  rentFrom: { type: String, default: null }, // YYYY-MM-DD, both days included
  rentTo: { type: String, default: null },
  days: { type: Number, default: 0 },
  items: [{
    _id: false,
    product: { type: Schema.Types.ObjectId, ref: 'Product' },
    name: String,
    mode: { type: String, enum: ['buy', 'rent'] },
    qty: Number,
    price: Number,
    deposit: Number,
    total: Number,
  }],
  subtotal: Number,
  discount: { type: Number, default: 0 },
  courierFee: Number,
  depositTotal: Number,
  total: Number,
  status: { type: String, enum: STATUSES, default: 'new', index: true },
  invoice: { number: String, issuedAt: Date, revisedAt: Date },
  paid: { type: Boolean, default: false },
  depositReturned: { type: Boolean, default: false },
}, { timestamps: true }));

export const Settings = model('Settings', new Schema({
  _id: { type: String, default: 'shop' },
  shopName: { type: String, default: 'D Lights' },
  phone: { type: String, default: '' },
  whatsapp: { type: String, default: '' },
  address: { type: String, default: '' },
  city: { type: String, default: '' }, // shown in search results, as in "lights to rent in Kochi"
  hours: { type: String, default: '' },
  email: { type: String, default: '' },
  ownerName: { type: String, default: '' },
  ownerRole: { type: String, default: '' },
  ownerAbout: { type: String, default: '' },
  ownerPhoto: { type: String, default: '' },
  gstin: { type: String, default: '' },
  invoiceSeq: { type: Number, default: 0 },
  courierFee: { ...money, default: 120 },
}));

export const Admin = model('Admin', new Schema({
  username: { type: String, unique: true, required: true },
  passwordHash: { type: String, required: true },
}));

export async function getSettings() {
  return Settings.findByIdAndUpdate('shop', {}, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }).lean();
}

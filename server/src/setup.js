// First run: writes server/.env with random secrets, creates the admin login and adds sample products.
// Safe to run again: it never overwrites an existing .env, admin or product.
import fs from 'node:fs';
import { randomBytes } from 'node:crypto';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { envFile, serverDir } from './env.js';
import { Admin, Product, addFirstCategories, getSettings } from './models.js';
import { sampleProducts } from './samples.js';

if (!fs.existsSync(envFile)) {
  const text = fs.readFileSync(`${serverDir}/.env.example`, 'utf8')
    .replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${randomBytes(32).toString('hex')}`)
    .replace(/^ADMIN_PASSWORD=.*$/m, `ADMIN_PASSWORD=${randomBytes(9).toString('base64url')}`);
  fs.writeFileSync(envFile, text);
  console.log('Created server/.env');
}
dotenv.config({ path: envFile, override: true, quiet: true });

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
const { ADMIN_USERNAME: username, ADMIN_PASSWORD: password } = process.env;
if (!(await Admin.exists({}))) {
  if (!username || !password) throw new Error('Set ADMIN_USERNAME and ADMIN_PASSWORD in server/.env');
  await Admin.create({ username, passwordHash: await bcrypt.hash(password, 10) });
  console.log('Created the admin login. Username and password are in server/.env');
}
if (!(await Product.exists({}))) {
  await Product.insertMany(sampleProducts);
  console.log(`Added ${sampleProducts.length} sample products`);
}
await addFirstCategories();
await getSettings();
await mongoose.disconnect();
console.log('Setup complete');

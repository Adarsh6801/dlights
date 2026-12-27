import './env.js';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { connect } from './db.js';
import { addFirstCategories, updateIndexes } from './models.js';
import { storageName } from './storage.js';

const app = createApp();
// A short network fault at start-up is waited out instead of stopping the shop
for (let connected = false; !connected;) {
  try {
    await connect();
    connected = true;
  } catch (e) {
    if (e.name !== 'MongooseServerSelectionError') throw e; // a wrong password or address will not fix itself
    const cause = [...(e.reason?.servers?.values() || [])].map((s) => s.error?.message).find(Boolean);
    console.error(`Cannot reach the database: ${cause || e.message} Trying again in 5 seconds.`);
    await mongoose.disconnect();
    await new Promise((r) => setTimeout(r, 5000));
  }
}
await updateIndexes();
await addFirstCategories();
const port = Number(process.env.PORT) || 4000;
const server = app.listen(port, () => console.log(`API ready on http://localhost:${port}. Files are stored on: ${storageName}`));
// The shop reuses its connections to the API. Node's usual 5 seconds can close one just as it is used again, which shows as an error page.
server.keepAliveTimeout = 65000;

import './env.js';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { addFirstCategories } from './models.js';
import { storageName } from './storage.js';

const app = createApp();
await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/dlights', { serverSelectionTimeoutMS: 5000 });
await addFirstCategories();
const port = Number(process.env.PORT) || 4000;
app.listen(port, () => console.log(`API ready on http://localhost:${port}. Files are stored on: ${storageName}`));

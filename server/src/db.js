import mongoose from 'mongoose';
import { trusted } from './env.js';

export const connect = () => mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/dlights', {
  serverSelectionTimeoutMS: 5000,
  ...(trusted && { ca: trusted }),
});

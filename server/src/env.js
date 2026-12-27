import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

export const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const envFile = path.join(serverDir, '.env');
export const uploadDir = path.join(serverDir, 'uploads');
dotenv.config({ path: envFile, quiet: true });

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { rootCertificates } from 'node:tls';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

export const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const envFile = path.join(serverDir, '.env');
export const uploadDir = path.join(serverDir, 'uploads');
dotenv.config({ path: envFile, quiet: true });

/**
 * An antivirus that scans secure connections signs them with its own certificate, which Windows trusts and Node does
 * not. EXTRA_CA_FILE names that certificate, so it is trusted too and the checks stay on. Undefined when not needed.
 */
export const trusted = process.env.EXTRA_CA_FILE ? [...rootCertificates, readFileSync(process.env.EXTRA_CA_FILE, 'utf8')] : undefined;

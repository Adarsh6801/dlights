// Files go to S3 when S3_BUCKET is set in server/.env, otherwise to folders on this computer.
// The bucket stays private: product photos are served by this API at /uploads, and
// customer documents only through the signed-in admin panel.
import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { serverDir, trusted, uploadDir } from './env.js';

const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf' };
const dirs = { products: uploadDir, documents: path.join(serverDir, 'private') };
const bucket = process.env.S3_BUCKET;
// a folder of its own, for a bucket that other projects use too
const prefix = process.env.S3_PREFIX ? process.env.S3_PREFIX.replace(/^\/+|\/+$/g, '') + '/' : '';
const key = (folder, name) => `${prefix}${folder}/${name}`;
const s3 = bucket && new S3Client({
  region: process.env.AWS_REGION || 'ap-south-1',
  requestChecksumCalculation: 'WHEN_REQUIRED',
  ...(trusted && { requestHandler: { httpsAgent: { ca: trusted, keepAlive: true, maxSockets: 50 } } }),
  // only for S3-compatible services such as MinIO
  ...(process.env.S3_ENDPOINT && { endpoint: process.env.S3_ENDPOINT, forcePathStyle: true }),
});
export const storageName = bucket ? `S3 bucket ${bucket}${prefix && `, folder ${prefix}`}` : 'this computer';

/** File type from its first bytes; the name and type sent by the browser are not trusted. */
export function fileType(b) {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
  if (b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return 'png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (b.toString('latin1', 0, 5) === '%PDF-') return 'pdf';
}

export async function save(folder, buffer, ext) {
  const name = `${randomUUID()}.${ext}`;
  if (s3) await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key(folder, name), Body: buffer, ContentType: TYPES[ext] }));
  else {
    await fs.mkdir(dirs[folder], { recursive: true });
    await fs.writeFile(path.join(dirs[folder], name), buffer);
  }
  return name;
}

/** Returns { stream, type }, or null if there is no such file. */
export async function open(folder, name) {
  const ext = /^[\w-]+\.(jpg|png|webp|pdf)$/.exec(name)?.[1];
  if (!ext) return null;
  try {
    if (s3) return { type: TYPES[ext], stream: (await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key(folder, name) }))).Body };
    const file = path.join(dirs[folder], name);
    await fs.access(file);
    return { type: TYPES[ext], stream: createReadStream(file) };
  } catch (e) {
    if (e.name === 'NoSuchKey' || e.code === 'ENOENT') return null;
    throw e;
  }
}

export async function remove(folder, name) {
  if (s3) await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key(folder, name) }));
  else await fs.rm(path.join(dirs[folder], name), { force: true });
}

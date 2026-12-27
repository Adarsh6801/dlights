const API = process.env.API_URL || 'http://127.0.0.1:4000';

/** Server-side read. Returns null if the API is down or the item does not exist. */
export async function read(path) {
  try {
    const r = await fetch(`${API}/api${path}`, { cache: 'no-store' });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

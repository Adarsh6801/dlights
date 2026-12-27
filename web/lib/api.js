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

/**
 * As read(), but null only means "does not exist"; if the API is down it throws.
 * Search engines drop pages that answer 404, so an outage must not look like one.
 */
export async function readItem(path) {
  const r = await fetch(`${API}/api${path}`, { cache: 'no-store' });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`The API answered ${r.status} for ${path}`);
  return r.json();
}

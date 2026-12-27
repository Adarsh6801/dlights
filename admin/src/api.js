export async function api(path, { method = 'GET', body } = {}) {
  const file = body instanceof FormData;
  let r;
  try {
    r = await fetch('/api/admin' + path, { method, headers: body && !file ? { 'Content-Type': 'application/json' } : undefined, body: file ? body : body && JSON.stringify(body) });
  } catch { throw new Error('No connection to the shop server.'); }
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/login') window.dispatchEvent(new Event('signed-out'));
  if (!r.ok) throw new Error(data.error || 'The shop server is not responding.');
  return data;
}
export const rupees = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
export const day = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

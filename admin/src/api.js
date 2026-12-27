export async function api(path, { method = 'GET', body } = {}) {
  const file = body instanceof FormData;
  let r;
  try {
    r = await fetch('/api/admin' + path, { method, headers: body && !file ? { 'Content-Type': 'application/json' } : undefined, body: file ? body : body && JSON.stringify(body) });
  } catch { throw new Error('No connection to the shop server.'); }
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/login') window.dispatchEvent(new Event('signed-out'));
  if (!r.ok) throw Object.assign(new Error(data.error || 'The shop server is not responding.'), { data });
  return data;
}
/** Today in India, as YYYY-MM-DD. */
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
export const rupees = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
/** "₹10 a day, ₹20 for 3 days" */
export const rentText = (p) => [(p.rentPerDay > 0 || !p.rentPacks?.length) && `${rupees(p.rentPerDay)} a day`, ...(p.rentPacks || []).map((k) => `${rupees(k.price)} for ${k.days} days`)].filter(Boolean).join(', ');
export const day = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

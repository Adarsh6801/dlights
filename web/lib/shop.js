export const rupees = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
/**
 * Rent of one piece for some days: the cheapest mix of single days and set prices such as 3 days for ₹20.
 * With set prices and no one-day price, every started set is charged in full.
 */
export function rentCost(perDay, packs, days) {
  const cost = [0];
  for (let d = 1; d <= days; d++) {
    cost[d] = Math.min(...(perDay || !packs?.length ? [cost[d - 1] + (perDay || 0)] : []), ...(packs || []).map((k) => cost[Math.max(0, d - k.days)] + k.price));
  }
  return cost[days];
}
/** What to show as the rent: [price, "a day"], [price, "for 3 days"]. `perDay` may be a customer's own price. */
export const rentPrices = (p, perDay = p.rentPerDay) => [...(perDay || !p.rentPacks?.length ? [[perDay, 'a day']] : []), ...(p.rentPacks || []).map((k) => [k.price, `for ${k.days} days`])];
export const rentText = (p, perDay) => rentPrices(p, perDay).map(([n, t]) => `${rupees(n)} ${t}`).join(', ');
export const todayStr = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
export const showDate = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export async function send(path, body) {
  let r;
  try {
    r = await fetch('/api' + path, body ? body instanceof FormData ? { method: 'POST', body } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  } catch {
    throw new Error('No connection. Check your internet and try again.');
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || 'The shop is not responding. Please try again.'), data);
  return data;
}

import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { getSettings } from './models.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const rs = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
const day = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

const picture = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const LOGO = picture('./logo.svg'), MARK = picture('./mark.svg').replace('role="img" aria-label="D Lights"', 'aria-hidden="true"');
// the logo's lettering says D Lights, so a renamed shop gets the symbol and its own name
const heading = (name) => (/^d\s*lights$/i.test(name.trim()) ? LOGO : `${MARK}${esc(name)}`);

export async function sendInvoice(res, o) {
  const shop = await getSettings();
  const nonce = randomBytes(16).toString('base64');
  const c = o.customer;
  const row = (label, value, cls = '') => `<tr class="${cls}"><th colspan="3">${label}</th><td>${value}</td></tr>`;
  res.set('Content-Security-Policy', `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'`);
  res.set('Cache-Control', 'private, no-store');
  res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(o.invoice.number)}</title><style>
*{box-sizing:border-box}body{margin:0;background:#fff;color:#2a0813;font:16px/1.5 system-ui,sans-serif}main{max-width:820px;margin:auto;padding:28px 16px}
h1{font-size:30px;margin:0 0 12px;line-height:1.1;display:flex;align-items:center;gap:12px}h1 svg{height:44px;flex:none}h2{font-size:15px;margin:0;color:#73525a;font-weight:600}p{margin:0;white-space:pre-line;overflow-wrap:anywhere}
.top,.who{display:flex;flex-wrap:wrap;justify-content:space-between;gap:20px}.top{border-bottom:4px solid #2a0813;padding-bottom:18px}.who{padding:20px 0}.right{text-align:right}
table{width:100%;border-collapse:collapse}th,td{padding:9px 4px;border-bottom:1px solid #dcc8cb;text-align:right;font-weight:400;vertical-align:top}thead th{color:#73525a;font-size:14px}th:first-child,td:first-child{text-align:left}tbody td:first-child{font-weight:600}tfoot th:first-child{text-align:right}.total th,.total td{font-weight:700;font-size:21px;border-bottom:0}
button{min-height:48px;padding:0 24px;border:0;border-radius:99px;background:#2a0813;color:#fff;font:600 16px system-ui;margin-top:24px;cursor:pointer}@media print{button{display:none}main{padding:0}}@media(max-width:520px){body{font-size:14px}.right{text-align:left}}
</style></head><body><main>
<div class="top"><div><h1>${heading(shop.shopName)}</h1><p>${esc([shop.address, shop.phone, shop.gstin && `GSTIN ${shop.gstin}`].filter(Boolean).join('\n'))}</p></div>
<div class="right"><h2>Invoice</h2><p><b>${esc(o.invoice.number)}</b>\n${day(o.invoice.issuedAt)}${o.invoice.revisedAt ? `\nRevised ${day(o.invoice.revisedAt)}` : ''}\nOrder ${esc(o.code)}</p></div></div>
<div class="who"><div><h2>Bill to</h2><p>${esc([c.company, c.name, c.phone, c.email, c.address, c.pincode].filter(Boolean).join('\n'))}</p></div>
${o.rentFrom ? `<div class="right"><h2>Rental</h2><p>${day(o.rentFrom)} to ${day(o.rentTo)}\n${o.days} ${o.days === 1 ? 'day' : 'days'}</p></div>` : ''}</div>
<table><thead><tr><th>Item</th><th>Qty</th><th>Price each</th><th>Amount</th></tr></thead>
<tbody>${o.items.map((i) => `<tr><td>${esc(i.name)} (${i.mode === 'rent' ? `rent for ${o.days} ${o.days === 1 ? 'day' : 'days'}` : 'sale'})</td><td>${i.qty}</td><td>${rs(i.price)}</td><td>${rs(i.total)}</td></tr>`).join('')}</tbody>
<tfoot>${row('Subtotal', rs(o.subtotal))}${o.discount ? row('Discount', '−' + rs(o.discount)) : ''}${o.courierFee ? row('Courier', rs(o.courierFee)) : ''}${o.depositTotal ? row('Refundable deposit', rs(o.depositTotal)) : ''}${row(o.paid ? 'Total, paid' : 'Total to pay', rs(o.total), 'total')}</tfoot></table>
${o.invoice.closedAt ? `<div class="who"><div><h2>Payment</h2><p>${esc([`${o.invoice.payment.method}, ${day(o.invoice.payment.paidOn)}`, o.invoice.payment.reference && `Reference ${o.invoice.payment.reference}`].filter(Boolean).join('\n'))}</p></div></div>` : ''}
<button id="print">Print or save as PDF</button></main><script nonce="${nonce}">document.getElementById('print').onclick=()=>print()</script></body></html>`);
}

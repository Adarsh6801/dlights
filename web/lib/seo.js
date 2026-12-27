import { headers } from 'next/headers';
import { read } from './api';

/** The site's public address. Set SITE_URL once there is a domain; until then it is taken from the request. */
export async function siteUrl() {
  if (process.env.SITE_URL) return new URL(process.env.SITE_URL).origin;
  const h = await headers();
  const host = h.get('x-forwarded-host') || h.get('host') || 'localhost:3000';
  const proto = h.get('x-forwarded-proto')?.split(',')[0] || (/^(localhost|127\.)/.test(host) ? 'http' : 'https');
  return `${proto}://${host}`;
}

/** " in Kochi", or nothing until the town is filled in under Shop details. */
export const inCity = (shop) => (shop?.city ? ` in ${shop.city}` : '');

/** "to rent or buy", from what the products are really offered for. */
export function offered(products) {
  const rent = products.some((p) => p.rentPerDay != null), buy = products.some((p) => p.buyPrice != null);
  return rent && buy ? 'to rent or buy' : rent ? 'for rent' : buy ? 'to buy' : '';
}

/** Search engines show about 155 letters. */
function clip(s = '') {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length <= 158 ? t : t.slice(0, 156).replace(/[\s,.;:]+\S*$/, '') + '…';
}

/** Title, description, main address and share card for one page. `path` leaves out anything that only filters or tracks. */
export async function pageMeta({ title, fullTitle, description, path, image, index = true, article }) {
  const name = (await read('/settings'))?.shopName || 'D Lights';
  const text = clip(description) || undefined;
  const images = [image ? { url: image, alt: title || name } : { url: '/og.jpg', width: 1200, height: 630, alt: name }];
  return {
    title: fullTitle ? { absolute: fullTitle } : title,
    description: text,
    ...(index ? { alternates: { canonical: path } } : { robots: { index: false, follow: true } }),
    openGraph: { title: fullTitle || title, description: text, url: path, siteName: name, locale: 'en_IN', images, ...(article ? { type: 'article', ...article } : { type: 'website' }) },
    twitter: { card: 'summary_large_image', title: fullTitle || title, description: text, images },
  };
}

/** For pages that are only useful to the person using them, such as the cart. */
export const privatePage = (title) => ({ title, robots: { index: false, follow: true } });

/** The shop itself, from the details in the admin panel. Empty details are left out. */
export function shopData(shop, site) {
  const digits = shop.phone?.replace(/[^\d+]/g, '');
  return {
    '@type': shop.address ? 'Store' : 'Organization', // a Store needs an address
    '@id': `${site}/#shop`,
    name: shop.shopName,
    url: `${site}/`,
    logo: `${site}/icon.png`,
    image: `${site}/og.jpg`,
    description: 'Mala bulbs, serial sets and MH lamps to rent or buy for weddings, festivals and events, and electricals for the home.',
    telephone: digits ? (digits.length === 10 ? `+91${digits}` : digits) : undefined,
    email: shop.email || undefined,
    address: shop.address ? { '@type': 'PostalAddress', streetAddress: shop.address, addressLocality: shop.city || undefined, addressCountry: 'IN' } : undefined,
    areaServed: shop.city || undefined,
    founder: shop.ownerName ? { '@type': 'Person', name: shop.ownerName } : undefined,
  };
}

/** `trail` is [name, path] pairs, starting below the home page. */
export const crumbData = (trail, site) => ({
  '@type': 'BreadcrumbList',
  itemListElement: [['Home', '/'], ...trail].map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: site + path })),
});

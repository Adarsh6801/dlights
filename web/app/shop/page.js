import Link from 'next/link';
import { notFound } from 'next/navigation';
import JsonLd from '@/components/JsonLd';
import ProductCard from '@/components/ProductCard';
import { read, readItem } from '@/lib/api';
import { crumbData, inCity, offered, pageMeta, siteUrl } from '@/lib/seo';

const one = (v) => (typeof v === 'string' ? v : '');

export async function generateMetadata({ searchParams }) {
  const sp = await searchParams;
  const slug = one(sp.category), mode = one(sp.mode), q = one(sp.q).trim();
  const [shop, categories] = await Promise.all([read('/settings'), readItem('/categories')]);
  const where = inCity(shop);
  if (q) return pageMeta({ title: `Search: ${q.slice(0, 60)}`, path: '/shop', index: false });
  const c = categories.find((x) => x.slug === slug);
  if (c) {
    // Rent and buy views of one category list nearly the same things, so the category page stands for both.
    const own = await readItem(`/products?category=${encodeURIComponent(slug)}`);
    const how = offered(own);
    return pageMeta({
      title: `${c.name} ${how}`.trim() + where,
      description: `${c.line} ${c.name} ${how}${where}. See prices and what is in stock. Shop pickup or courier.`,
      path: `/shop?category=${c.slug}`, image: c.image, index: own.length > 0,
    });
  }
  if (mode === 'rent') return pageMeta({ title: `Wedding and festival lights for rent${where}`, description: `Rent mala bulbs, serial sets and MH lamps by the day${where}. Pick your dates and see what is free. Refundable deposit, shop pickup or courier.`, path: '/shop?mode=rent' });
  if (mode === 'buy') return pageMeta({ title: `Buy decorative lights and electricals${where}`, description: `Buy mala bulbs, serial sets, MH lamps, LED bulbs and extension boards${where}. Shop pickup or courier.`, path: '/shop?mode=buy' });
  return pageMeta({ title: `Event lights and electricals to rent or buy${where}`, description: `All our mala bulbs, serial sets, MH lamps, cables and home electricals${where}, with prices to rent by the day or buy.`, path: '/shop' });
}

export default async function Shop({ searchParams }) {
  const sp = await searchParams;
  const now = { category: one(sp.category), mode: one(sp.mode), q: one(sp.q) };
  const query = (patch) => {
    const u = new URLSearchParams(Object.entries({ ...now, ...patch }).filter(([, v]) => v));
    return `?${u}`;
  };
  const [products, categories] = await Promise.all([readItem('/products' + query({})), readItem('/categories')]);
  const kind = categories.find((c) => c.slug === now.category);
  if (now.category && !kind) notFound();
  const title = kind?.name || 'All products';
  const chip = (label, patch) => {
    const on = Object.entries(patch).every(([k, v]) => now[k] === v);
    return <Link key={label} href={'/shop' + query(patch)} aria-current={on ? 'true' : undefined} scroll={false}>{label}</Link>;
  };
  return (
    <div className="page wrap">
      <h1>{title}{now.mode === 'rent' ? ' for rent' : now.mode === 'buy' ? ' for sale' : ''}</h1>
      {kind && <JsonLd data={[crumbData([['Products', '/shop'], [kind.name, `/shop?category=${kind.slug}`]], await siteUrl())]} />}
      {kind?.line && <p className="lead">{kind.line}</p>}
      <div className="filters">
        <div className="chips" role="group" aria-label="Rent or buy">{chip('Rent and buy', { mode: '' })}{chip('Rent', { mode: 'rent' })}{chip('Buy', { mode: 'buy' })}</div>
        <div className="chips" role="group" aria-label="Category">{chip('All', { category: '' })}{categories.map((c) => chip(c.name, { category: c.slug }))}</div>
        <form action="/shop" className="search">
          {now.category && <input type="hidden" name="category" value={now.category} />}
          {now.mode && <input type="hidden" name="mode" value={now.mode} />}
          <input key={now.q} id="q" type="search" name="q" defaultValue={now.q} placeholder="Search products" aria-label="Search products" />
          <button className="btn">Search</button>
        </form>
      </div>
      {products.length ? <div className="grid">{products.map((p) => <ProductCard key={p._id} p={p} mode={now.mode} />)}</div>
        : <p className="notice">Nothing matches. <Link href="/shop">Show all products</Link></p>}
    </div>
  );
}

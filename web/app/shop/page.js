import Link from 'next/link';
import ProductCard from '@/components/ProductCard';
import { read } from '@/lib/api';

export const metadata = { title: 'Products' };

export default async function Shop({ searchParams }) {
  const sp = await searchParams;
  const one = (v) => (typeof v === 'string' ? v : '');
  const now = { category: one(sp.category), mode: one(sp.mode), q: one(sp.q) };
  const query = (patch) => {
    const u = new URLSearchParams(Object.entries({ ...now, ...patch }).filter(([, v]) => v));
    return `?${u}`;
  };
  const [products, categories] = await Promise.all([read('/products' + query({})), read('/categories')]);
  const title = categories?.find((c) => c.slug === now.category)?.name || 'All products';
  const chip = (label, patch) => {
    const on = Object.entries(patch).every(([k, v]) => now[k] === v);
    return <Link key={label} href={'/shop' + query(patch)} aria-current={on ? 'true' : undefined} scroll={false}>{label}</Link>;
  };
  return (
    <div className="page wrap">
      <h1>{title}{now.mode === 'rent' ? ' for rent' : now.mode === 'buy' ? ' for sale' : ''}</h1>
      <div className="filters">
        <div className="chips" role="group" aria-label="Rent or buy">{chip('Rent and buy', { mode: '' })}{chip('Rent', { mode: 'rent' })}{chip('Buy', { mode: 'buy' })}</div>
        <div className="chips" role="group" aria-label="Category">{chip('All', { category: '' })}{categories?.map((c) => chip(c.name, { category: c.slug }))}</div>
        <form action="/shop" className="search">
          {now.category && <input type="hidden" name="category" value={now.category} />}
          {now.mode && <input type="hidden" name="mode" value={now.mode} />}
          <input key={now.q} id="q" type="search" name="q" defaultValue={now.q} placeholder="Search products" aria-label="Search products" />
          <button className="btn">Search</button>
        </form>
      </div>
      {!products ? <p className="notice">The product list is not available right now. Please try again shortly.</p>
        : products.length ? <div className="grid">{products.map((p) => <ProductCard key={p._id} p={p} mode={now.mode} />)}</div>
        : <p className="notice">Nothing matches. <Link href="/shop">Show all products</Link></p>}
    </div>
  );
}

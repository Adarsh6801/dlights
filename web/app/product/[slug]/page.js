import Link from 'next/link';
import { notFound } from 'next/navigation';
import Art, { stock } from '@/components/Art';
import AddToCart from '@/components/AddToCart';
import JsonLd from '@/components/JsonLd';
import ProductCard from '@/components/ProductCard';
import { read, readItem } from '@/lib/api';
import { crumbData, inCity, offered, pageMeta, siteUrl } from '@/lib/seo';
import { rupees } from '@/lib/shop';

const get = (slug) => readItem(`/products/${encodeURIComponent(slug)}`);
export async function generateMetadata({ params }) {
  const p = await get((await params).slug);
  if (!p) return {};
  const prices = [p.rentPerDay != null && `Rent ${rupees(p.rentPerDay)} a day`, p.buyPrice != null && `Buy ${rupees(p.buyPrice)}`].filter(Boolean).join(', ');
  return pageMeta({
    title: `${p.name} ${offered([p])}`.trim() + inCity(await read('/settings')),
    description: `${prices && prices + '. '}${p.description}`,
    path: `/product/${p.slug}`, image: p.image || stock(p.drawing),
  });
}

export default async function ProductPage({ params, searchParams }) {
  const p = await get((await params).slug);
  if (!p) notFound();
  const [site, near] = await Promise.all([siteUrl(), read(`/products?category=${encodeURIComponent(p.category)}`)]);
  const others = near?.filter((x) => x._id !== p._id).slice(0, 4) || [];
  const url = `${site}/product/${p.slug}`;
  const data = [crumbData([['Products', '/shop'], ...(p.categoryName ? [[p.categoryName, `/shop?category=${p.category}`]] : []), [p.name, `/product/${p.slug}`]], site)];
  // Search engines read an offer as the price to buy, so rent is left out and rental-only products get no offer.
  if (p.buyPrice != null) data.push({
    '@type': 'Product', name: p.name, description: p.description || undefined, sku: p.slug, category: p.categoryName || undefined, url, image: [site + (p.image || stock(p.drawing))],
    additionalProperty: p.specs.map((s) => ({ '@type': 'PropertyValue', name: s.label, value: s.value })),
    offers: { '@type': 'Offer', url, price: p.buyPrice, priceCurrency: 'INR', availability: `https://schema.org/${p.saleStock > 0 ? 'InStock' : 'OutOfStock'}`, itemCondition: 'https://schema.org/NewCondition', seller: { '@id': `${site}/#shop` } },
  });
  return (
    <div className="page wrap">
      <JsonLd data={data} />
      <p className="crumb"><Link href="/shop">Products</Link> / <Link href={`/shop?category=${p.category}`}>{p.categoryName}</Link></p>
      <div className="product">
        <div className="tile"><Art {...p} eager /></div>
        <div>
          <h1>{p.name}</h1>
          <p className="lead">{p.description}</p>
          <AddToCart p={p} start={(await searchParams).mode} />
          {p.specs.length > 0 && <dl className="specs">{p.specs.map((s) => <div key={s.label}><dt>{s.label}</dt><dd>{s.value}</dd></div>)}</dl>}
        </div>
      </div>
      {others.length > 0 && <section className="more"><h2>More in {p.categoryName}</h2><div className="grid">{others.map((x) => <ProductCard key={x._id} p={x} />)}</div></section>}
    </div>
  );
}

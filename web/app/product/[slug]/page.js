import Link from 'next/link';
import { notFound } from 'next/navigation';
import Art from '@/components/Art';
import AddToCart from '@/components/AddToCart';
import { read } from '@/lib/api';

const get = (slug) => read(`/products/${encodeURIComponent(slug)}`);
export async function generateMetadata({ params }) {
  const p = await get((await params).slug);
  return p ? { title: p.name, description: p.description } : {};
}

export default async function ProductPage({ params, searchParams }) {
  const p = await get((await params).slug);
  if (!p) notFound();
  return (
    <div className="page wrap">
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
    </div>
  );
}

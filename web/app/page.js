import Link from 'next/link';
import Art from '@/components/Art';
import JsonLd from '@/components/JsonLd';
import Hero from '@/components/Hero';
import Owner from '@/components/Owner';
import { PostCard } from '@/components/Posts';
import ProductCard from '@/components/ProductCard';
import Works from '@/components/Works';
import { read } from '@/lib/api';
import { inCity, pageMeta, shopData, siteUrl } from '@/lib/seo';
import { rupees } from '@/lib/shop';

const STEPS = [
  ['Pick your dates', 'You see only what is free on every day you need.'],
  ['Get the lights', 'Collect them from the shop, or have them sent by courier.'],
  ['Pay the shop', 'No online payment. You settle directly with us.'],
  ['Bring them back', 'Your deposit is returned once the lights are checked.'],
];
const PICTURE = { mala: 'mala', serial: 'serial', mh: 'mh', accessory: 'accessory', led: 'electronics', electronics: 'electronics' };

export async function generateMetadata() {
  const shop = await read('/settings');
  return pageMeta({
    fullTitle: `${shop?.shopName || 'D Lights'}: wedding and festival lights to rent or buy${inCity(shop)}`,
    description: `Rent or buy mala bulbs, serial sets and MH lamps${inCity(shop)} for weddings, festivals and events. Everyday electricals too. Shop pickup or courier.`,
    path: '/',
  });
}

export default async function Home() {
  const site = await siteUrl();
  const [products, shop, categories, posts, works] = await Promise.all([read('/products'), read('/settings'), read('/categories'), read('/posts'), read('/works')]);
  const kinds = categories?.filter((c) => c.onHome) || [];
  const picks = products?.filter((p) => p.featured).slice(0, 8) || [];
  const shown = picks.length ? picks : products?.slice(0, 8) || [];
  return (
    <>
      {shop && <JsonLd data={[shopData(shop, site), { '@type': 'WebSite', '@id': `${site}/#site`, name: shop.shopName, url: `${site}/`, inLanguage: 'en-IN', publisher: { '@id': `${site}/#shop` } }]} />}
      <Hero name={shop?.shopName || 'D Lights'} />
      {kinds.length > 0 && <section className="band"><div className="wrap">
        <div className="head"><h2>What we have</h2><Link href="/shop">See everything</Link></div>
        <div className={`kinds n${Math.min(kinds.length, 6)}`}>
          {kinds.map((c) => <Link key={c.slug} href={`/shop?category=${c.slug}`} className="kind"><Art image={c.image || `/renders/cat-${PICTURE[c.drawing]}.webp`} /><div><h3>{c.name}</h3>{c.line && <p>{c.line}</p>}</div></Link>)}
        </div>
      </div></section>}
      <section className="band soft"><div className="wrap">
        <div className="head"><h2>Popular right now</h2><Link href="/shop">All products</Link></div>
        {shown.length ? <div className="grid">{shown.map((p) => <ProductCard key={p._id} p={p} />)}</div> : <p>The product list is not available right now. Please try again shortly.</p>}
      </div></section>
      {works?.length > 0 && <section className="band"><div className="wrap">
        <div className="head"><h2>Our work</h2><Link href="/work">All our work</Link></div>
        <Works works={works.slice(0, 6)} heading="h3" />
      </div></section>}
      <section className="band rent"><div className="wrap">
        <div><h2>Renting is simple</h2><p>Pay for the days you use the lights, not for storing them the rest of the year.</p><Link className="btn" href="/shop?mode=rent">See lights for rent</Link></div>
        <ol>{STEPS.map(([t, d]) => <li key={t}><h3>{t}</h3><p>{d}</p></li>)}</ol>
      </div></section>
      <section className="band"><div className="wrap ways">
        <div><h2>Pick up from the shop</h2><p>Free. We call you when your order is packed.</p>{shop?.address && <p><b>{shop.address}</b></p>}{shop?.hours && <p>{shop.hours}</p>}</div>
        <div><h2>Get it by courier</h2><p>{shop ? `${rupees(shop.courierFee)} for the whole order, however much you take.` : 'One charge for the whole order.'} Rented lights come back to us by the return date.</p></div>
      </div></section>
      {shop?.ownerName && <section className="band soft"><div className="wrap"><Owner shop={shop} /></div></section>}
      {posts?.length > 0 && <section className="band"><div className="wrap"><div className="head"><h2>From the blog</h2><Link href="/blog">All posts</Link></div><div className="posts">{posts.slice(0, 3).map((p) => <PostCard key={p._id} p={p} />)}</div></div></section>}
    </>
  );
}

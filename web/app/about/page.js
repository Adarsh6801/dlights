import Link from 'next/link';
import JsonLd from '@/components/JsonLd';
import Owner from '@/components/Owner';
import { read } from '@/lib/api';
import { inCity, pageMeta, shopData, siteUrl } from '@/lib/seo';
import { rupees } from '@/lib/shop';
export async function generateMetadata() {
  const shop = await read('/settings');
  return pageMeta({
    title: `About our lights and electricals shop${inCity(shop)}`,
    description: `We rent and sell lights for weddings, festivals and events${inCity(shop)}, and electricals for the home. ${[shop?.address, shop?.hours].filter(Boolean).join('. ')}`,
    path: '/about',
  });
}
export default async function About() {
  const shop = await read('/settings');
  const facts = [['Address', shop?.address], ['Opening hours', shop?.hours], ['Phone', shop?.phone && <a href={`tel:${shop.phone.replace(/[^\d+]/g, '')}`}>{shop.phone}</a>], ['Email', shop?.email && <a href={`mailto:${shop.email}`}>{shop.email}</a>], ['Courier', shop && `${rupees(shop.courierFee)} an order`]].filter(([, v]) => v);
  return (
    <div className="page wrap">
      {shop && <JsonLd data={[shopData(shop, await siteUrl())]} />}
      <h1>{shop?.shopName || 'About the shop'}</h1>
      <p className="lead">We rent and sell lights for weddings, festivals and events, and sell electricals for the home.</p>
      <Owner shop={shop} />
      <div className="visit"><h2>Visit or contact us</h2><dl className="specs">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></div>
      <div className="row"><Link className="btn" href="/shop">See all products</Link></div>
    </div>
  );
}

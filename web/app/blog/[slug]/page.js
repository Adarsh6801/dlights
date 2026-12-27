import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Body, postDate } from '@/components/Posts';
import JsonLd from '@/components/JsonLd';
import { read, readItem } from '@/lib/api';
import { crumbData, pageMeta, siteUrl } from '@/lib/seo';
const get = (slug) => readItem(`/posts/${encodeURIComponent(slug)}`);
export async function generateMetadata({ params }) {
  const p = await get((await params).slug);
  return p ? pageMeta({ title: p.title, description: p.summary || p.body.replace(/^## |^[-*] |\*\*/gm, ''), path: `/blog/${p.slug}`, image: p.image, article: { publishedTime: p.publishedAt, modifiedTime: p.updatedAt } }) : {};
}
export default async function PostPage({ params }) {
  const p = await get((await params).slug);
  if (!p) notFound();
  const [shop, site] = await Promise.all([read('/settings'), siteUrl()]);
  const publisher = { '@type': 'Organization', '@id': `${site}/#shop`, name: shop?.shopName || 'D Lights', url: `${site}/` };
  const data = [{
    '@type': 'BlogPosting', headline: p.title, description: p.summary || undefined, image: site + (p.image || '/og.jpg'), url: `${site}/blog/${p.slug}`,
    datePublished: p.publishedAt, dateModified: p.updatedAt, publisher,
    author: shop?.ownerName ? { '@type': 'Person', name: shop.ownerName, url: `${site}/about` } : publisher,
  }, crumbData([['Blog', '/blog'], [p.title, `/blog/${p.slug}`]], site)];
  return (
    <article className="page wrap article">
      <JsonLd data={data} />
      <p className="crumb"><Link href="/blog">Blog</Link></p>
      <h1>{p.title}</h1>
      <time dateTime={p.publishedAt}>{postDate(p.publishedAt)}</time>
      {p.image && <img className="cover" src={p.image} alt={p.title} />}
      <div className="prose"><Body text={p.body} /></div>
      <Link className="btn" href="/shop">See our products</Link>
    </article>
  );
}

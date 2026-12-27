import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Body, postDate } from '@/components/Posts';
import { read } from '@/lib/api';
const get = (slug) => read(`/posts/${encodeURIComponent(slug)}`);
export async function generateMetadata({ params }) {
  const p = await get((await params).slug);
  return p ? { title: p.title, description: p.summary || undefined, openGraph: p.image ? { images: [p.image] } : undefined } : {};
}
export default async function PostPage({ params }) {
  const p = await get((await params).slug);
  if (!p) notFound();
  return (
    <article className="page wrap article">
      <p className="crumb"><Link href="/blog">Blog</Link></p>
      <h1>{p.title}</h1>
      <time dateTime={p.publishedAt}>{postDate(p.publishedAt)}</time>
      {p.image && <img className="cover" src={p.image} alt="" />}
      <div className="prose"><Body text={p.body} /></div>
      <Link className="btn" href="/shop">See our products</Link>
    </article>
  );
}

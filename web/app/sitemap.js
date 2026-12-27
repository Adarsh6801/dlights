import { stock } from '@/components/Art';
import { readItem } from '@/lib/api';
import { siteUrl } from '@/lib/seo';

const newest = (list) => (list.length ? new Date(Math.max(...list.map((x) => Date.parse(x.updatedAt)))) : undefined);

export default async function sitemap() {
  const [site, products, categories, posts, works] = await Promise.all([siteUrl(), readItem('/products'), readItem('/categories'), readItem('/posts'), readItem('/works')]);
  const changed = newest(products);
  return [
    { url: `${site}/`, lastModified: changed },
    { url: `${site}/shop`, lastModified: changed },
    ...['rent', 'buy'].map((mode) => ({ url: `${site}/shop?mode=${mode}`, lastModified: changed })),
    ...categories.map((c) => [c, products.filter((p) => p.category === c.slug)]).filter(([, own]) => own.length)
      .map(([c, own]) => ({ url: `${site}/shop?category=${c.slug}`, lastModified: newest([c, ...own]) })),
    ...products.map((p) => ({ url: `${site}/product/${p.slug}`, lastModified: new Date(p.updatedAt), images: [site + (p.image || stock(p.drawing))] })),
    ...(posts.length ? [{ url: `${site}/blog`, lastModified: newest(posts) }] : []),
    ...posts.map((p) => ({ url: `${site}/blog/${p.slug}`, lastModified: new Date(p.updatedAt), ...(p.image && { images: [site + p.image] }) })),
    ...(works.length ? [{ url: `${site}/work`, lastModified: newest(works), images: works.flatMap((w) => w.photos).slice(0, 1000).map((p) => site + p) }] : []),
    { url: `${site}/about` },
  ];
}

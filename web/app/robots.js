import { siteUrl } from '@/lib/seo';

// Pages marked noindex (cart, account and so on) stay open here, or search engines could not read the mark.
export default async function robots() {
  return { rules: { userAgent: '*', allow: '/', disallow: '/api/' }, sitemap: `${await siteUrl()}/sitemap.xml` };
}

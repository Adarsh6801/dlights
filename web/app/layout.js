import Link from 'next/link';
import { AccountProvider } from '@/components/Account';
import { CartProvider } from '@/components/Cart';
import Header from '@/components/Header';
import { read } from '@/lib/api';
import { siteUrl } from '@/lib/seo';
import './globals.css';


export const viewport = { themeColor: '#15171a' };
export async function generateMetadata() {
  const name = (await read('/settings'))?.shopName || 'D Lights';
  return {
    metadataBase: new URL(await siteUrl()),
    title: { default: `${name}: lights and electricals to rent or buy`, template: `%s | ${name}` },
    description: 'Mala bulbs, serial sets and MH lamps to rent or buy for weddings and festivals, and everyday electricals. Shop pickup or courier.',
  };
}

export default async function Layout({ children }) {
  const [settings, categories] = await Promise.all([read('/settings'), read('/categories')]);
  const shop = settings || { shopName: 'D Lights' };
  const wa = shop.whatsapp?.replace(/\D/g, '');
  return (
    <html lang="en-IN">
      <body>
        <AccountProvider><CartProvider>
          <a className="skip" href="#main">Skip to content</a>
          <Header shopName={shop.shopName} categories={categories} />
          <main id="main">{children}</main>
          <footer>
            <div className="wrap">
              <div><h2>{shop.shopName}</h2><p>Lights for weddings, festivals and events, and electricals for the home.</p>{shop.ownerName && <p>{shop.ownerName}{shop.ownerRole && `, ${shop.ownerRole}`}</p>}</div>
              <div>
                <h3>Products</h3>
                {categories?.map((c) => <Link key={c.slug} href={`/shop?category=${c.slug}`}>{c.name}</Link>)}
              </div>
              <div><h3>Help</h3><Link href="/about">About the shop</Link><Link href="/blog">Blog</Link><Link href="/cart">Cart</Link><Link href="/account">Your account</Link><Link href="/track">Find an order</Link></div>
              {(shop.phone || shop.address || shop.hours || wa) && (
                <div>
                  <h3>Shop</h3>
                  {shop.address && <p>{shop.address}</p>}
                  {shop.hours && <p>{shop.hours}</p>}
                  {shop.phone && <a href={`tel:${shop.phone.replace(/[^\d+]/g, '')}`}>{shop.phone}</a>}
                  {shop.email && <a href={`mailto:${shop.email}`}>{shop.email}</a>}
                  {wa && <a href={`https://wa.me/${wa.length === 10 ? '91' + wa : wa}`}>WhatsApp</a>}
                </div>
              )}
            </div>
          </footer>
        </CartProvider></AccountProvider>
      </body>
    </html>
  );
}

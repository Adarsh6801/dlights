import { AccountProvider } from '@/components/Account';
import { CartProvider } from '@/components/Cart';
import Footer from '@/components/Footer';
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
  return (
    <html lang="en-IN">
      <body>
        <AccountProvider><CartProvider>
          <a className="skip" href="#main">Skip to content</a>
          <Header shopName={shop.shopName} categories={categories} />
          <main id="main">{children}</main>
          <Footer shop={shop} categories={categories} />
        </CartProvider></AccountProvider>
      </body>
    </html>
  );
}

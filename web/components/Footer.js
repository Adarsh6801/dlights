import Link from 'next/link';
import Logo from './Logo';
import { rupees } from '@/lib/shop';

const Icon = ({ d }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const PIN = 'M12 21s7-6.2 7-11.5a7 7 0 1 0-14 0C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z';
const CLOCK = 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2';
const PHONE = 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z';
const MAIL = 'M3 6h18v12H3zM3 7l9 6 9-6';
const CHAT = 'M4 20l1.3-4A8.5 8.5 0 1 1 8.3 19zM9 10h6M9 13.5h4';

export default function Footer({ shop, categories }) {
  const digits = shop.whatsapp?.replace(/\D/g, '');
  const wa = digits && `https://wa.me/${digits.length === 10 ? '91' + digits : digits}`;
  const tel = shop.phone && `tel:${shop.phone.replace(/[^\d+]/g, '')}`;
  const contact = shop.phone || shop.address || shop.hours || shop.email || wa;
  return (
    <footer>
      <div className="garland" aria-hidden="true" />
      <div className="wrap">
        <div className="invite">
          <div><h2>Planning a wedding or a festival?</h2><p>Choose your dates and see which lights are free.</p></div>
          <div className="row"><Link className="btn" href="/shop?mode=rent">See lights for rent</Link>
            {wa ? <a className="btn glassy" href={wa}><Icon d={CHAT} />WhatsApp us</a> : tel && <a className="btn glassy" href={tel}><Icon d={PHONE} />Call the shop</a>}</div>
        </div>
        <div className="columns">
          <div className="about-shop">
            <Link href="/" className="home"><Logo name={shop.shopName} white /></Link>
            <p>Lights for weddings, festivals and events, and electricals for the home.</p>
            {shop.ownerName && <p>{shop.ownerName}{shop.ownerRole && `, ${shop.ownerRole}`}</p>}
          </div>
          {contact && <address>
            <h3>Visit or contact us</h3>
            {shop.address && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${shop.shopName}, ${shop.address}`)}`}><Icon d={PIN} /><span>{shop.address}</span></a>}
            {shop.hours && <p><Icon d={CLOCK} /><span>{shop.hours}</span></p>}
            {tel && <a href={tel}><Icon d={PHONE} />{shop.phone}</a>}
            {shop.email && <a href={`mailto:${shop.email}`}><Icon d={MAIL} /><span>{shop.email}</span></a>}
          </address>}
          <nav aria-label="Products"><h3>Products</h3>{categories?.map((c) => <Link key={c.slug} href={`/shop?category=${c.slug}`}>{c.name}</Link>)}<Link href="/shop">All products</Link></nav>
          <nav aria-label="Your orders"><h3>Your orders</h3><Link href="/track">Find an order</Link><Link href="/account">Your account</Link><Link href="/cart">Cart</Link></nav>
          <nav aria-label="The shop"><h3>The shop</h3><Link href="/about">About us</Link><Link href="/work">Our work</Link><Link href="/blog">Blog</Link></nav>
        </div>
        <div className="last">
          <p>© {new Date().getFullYear()} {shop.shopName}{shop.gstin && `. GSTIN ${shop.gstin}`}</p>
          {shop.courierFee != null && <p>Free shop pickup, or courier for {rupees(shop.courierFee)} an order</p>}
          <a href="#main">Back to top</a>
        </div>
      </div>
    </footer>
  );
}

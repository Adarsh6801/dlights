'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAccount } from './Account';
import { useCart } from './Cart';
import Logo from './Logo';

export default function Header({ shopName, categories }) {
  const { count } = useCart();
  const { user } = useAccount();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [onPhoto, setOnPhoto] = useState(path === '/'); // the bar is see-through only while the hero is behind it
  const button = useRef(null);
  useEffect(() => {
    const hero = document.querySelector('.hero');
    if (!hero) { setOnPhoto(false); return; }
    const seen = new IntersectionObserver(([e]) => setOnPhoto(e.isIntersecting), { rootMargin: '0px 0px -91% 0px' });
    seen.observe(hero);
    return () => seen.disconnect();
  }, [path]);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const key = (e) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', key);
    return () => { document.body.style.overflow = ''; window.removeEventListener('keydown', key); };
  }, [open]);
  const link = (href, label) => <Link href={href} onClick={() => setOpen(false)} aria-current={path === href ? 'page' : undefined}>{label}</Link>;
  return (
    <header className={`top ${onPhoto && !open ? 'over' : ''}`}>
      <div className="wrap bar">
        <Link href="/" className="brand"><Logo name={shopName} /></Link>
        <nav aria-label="Main">{link('/shop?mode=rent', 'Rent')}{link('/shop?mode=buy', 'Buy')}{link('/work', 'Our work')}{link('/blog', 'Blog')}{link('/about', 'About')}</nav>
        <div className="tools">
          <span className="wide-only">{user ? link('/account', 'Account') : link('/login', 'Sign in')}</span>
          <Link href="/cart" className="cart-link" aria-label={`Cart, ${count} ${count === 1 ? 'item' : 'items'}`}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2.4l2.2 11h10.6L20.5 7H6.2M9 20.2h.01M17 20.2h.01" /></svg>{count > 0 && <b key={count}>{count}</b>}</Link>
          <button ref={button} type="button" className="burger" aria-expanded={open} aria-controls="menu" aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(!open)}><i /><i /></button>
        </div>
      </div>
      {open && <div className="menu" id="menu"><div className="wrap">
        {link('/shop?mode=rent', 'Rent')}{link('/shop?mode=buy', 'Buy')}
        {categories?.map((c) => <span className="sub" key={c.slug}>{link(`/shop?category=${c.slug}`, c.name)}</span>)}
        {link('/work', 'Our work')}{link('/blog', 'Blog')}{link('/about', 'About the shop')}{user ? link('/account', 'Your account') : link('/login', 'Sign in or register')}
      </div></div>}
    </header>
  );
}

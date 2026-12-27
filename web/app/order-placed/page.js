'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import OrderView from '@/components/OrderView';

export default function Placed() {
  const [o, setO] = useState();
  useEffect(() => {
    try { setO(JSON.parse(sessionStorage.getItem('dlights-order'))); } catch { setO(null); }
  }, []);
  if (o === undefined) return <div className="page wrap" />;
  if (!o) return <div className="page wrap narrow"><h1>Find your order</h1><p className="lead">Use your order number and mobile number.</p><Link className="btn" href="/track">My order</Link></div>;
  return (
    <div className="page wrap">
      <h1>Order placed</h1>
      <p className="lead">Your order number is <b>{o.code}</b>. You can follow it in <Link href="/account">your account</Link>. The shop will call you to confirm.</p>
      <OrderView o={o} />
    </div>
  );
}

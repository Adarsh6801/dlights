'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAccount } from '@/components/Account';
import OrderView from '@/components/OrderView';
import { rupees, send, showDate } from '@/lib/shop';

const NAMES = { new: 'Waiting for the shop', confirmed: 'Confirmed', ready: 'Ready', handed_over: 'With you', completed: 'Completed', cancelled: 'Cancelled' };

export default function Account() {
  const { user, signOut } = useAccount();
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (user) send('/account/orders').then(setOrders, (e) => setError(e.message));
  }, [user]);
  if (user === undefined) return <div className="page wrap" />;
  if (!user) return (
    <div className="page wrap narrow"><h1>Your account</h1><p className="lead">Sign in to see your orders and invoices.</p>
      <div className="row"><Link className="btn" href="/login">Sign in</Link><Link className="btn ghost" href="/register">Create an account</Link></div></div>
  );
  return (
    <div className="page wrap">
      <title>Your account</title>
      <div className="head"><h1>{user.company || user.name}</h1><button type="button" className="link" onClick={signOut}>Sign out</button></div>
      <p className="lead">{[user.company && user.name, user.email, user.phone].filter(Boolean).join(', ')}</p>
      <h2>Your orders</h2>
      {error && <p className="bad" role="alert">{error}</p>}
      {orders?.length === 0 && <p className="notice">No orders yet. <Link href="/shop">See all products</Link></p>}
      {orders?.map((o) => (
        <details key={o.code} className="past">
          <summary><b>{o.code}</b><span>{o.rentFrom ? `Rent, ${showDate(o.rentFrom)}` : 'Buy'}</span><span>{rupees(o.total)}</span><span>{NAMES[o.status]}</span></summary>
          {o.invoice && <p><a className="btn" href={`/api/account/orders/${o.code}/invoice`} target="_blank" rel="noreferrer">Open invoice {o.invoice}</a></p>}
          <OrderView o={o} />
        </details>
      ))}
    </div>
  );
}

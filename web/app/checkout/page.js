'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAccount } from '@/components/Account';
import Totals from '@/components/Totals';
import { rupees, send, showDate } from '@/lib/shop';
import { orderBody, useQuote } from '@/lib/useQuote';

export default function Checkout() {
  const { cart, quote, error, loading, refresh } = useQuote();
  const router = useRouter();
  const { user, setUser } = useAccount();
  useEffect(() => { if (user === null) router.replace('/login?next=checkout'); }, [user, router]);
  const busy = useRef(false);
  const [sending, setSending] = useState(false);
  const [fail, setFail] = useState('');
  const courier = cart.fulfilment === 'courier';

  async function submit(e) {
    e.preventDefault();
    if (busy.current) return;
    busy.current = true; setSending(true); setFail('');
    const customer = Object.fromEntries(new FormData(e.currentTarget));
    delete customer.way;
    try {
      const order = await send('/orders', { ...orderBody(cart), customer, expectedTotal: quote.total });
      try { sessionStorage.setItem('dlights-order', JSON.stringify(order)); } catch { /* storage blocked */ }
      router.push('/order-placed');
      cart.clear();
    } catch (err) {
      busy.current = false; setSending(false); setFail(err.message);
      if (err.signIn) setUser(null);
      else if (err.problems || err.changed) refresh();
    }
  }

  if (!user) return <div className="page wrap"><h1>Checkout</h1></div>;
  if (cart.ready && !cart.items.length && !sending) return <div className="page wrap narrow"><h1>Your cart is empty</h1><Link className="btn" href="/shop">See all products</Link></div>;
  return (
    <div className="page wrap">
      <h1>Checkout</h1>
      <form className="split" onSubmit={submit}>
        <div className="form">
          <fieldset className="switch">
            <legend>How do you want your order?</legend>
            <label><input type="radio" name="way" checked={!courier} onChange={() => cart.set({ fulfilment: 'pickup' })} /><span><b>Shop pickup</b>Free</span></label>
            <label><input type="radio" name="way" checked={courier} onChange={() => cart.set({ fulfilment: 'courier' })} /><span><b>Courier</b>To your address</span></label>
          </fieldset>
          <label>Name<input id="name" defaultValue={user.name} name="name" autoComplete="name" required minLength={2} maxLength={80} /></label>
          <label>Mobile number<input id="phone" defaultValue={user.phone} name="phone" type="tel" autoComplete="tel" required maxLength={18} /></label>
          {courier && <>
            <label>Delivery address<textarea id="address" name="address" rows={3} autoComplete="street-address" required minLength={10} maxLength={400} /></label>
            <label>PIN code<input id="pincode" name="pincode" inputMode="numeric" autoComplete="postal-code" required pattern="[1-9][0-9]{5}" title="6-digit PIN code" maxLength={6} /></label>
          </>}
          <label>Note for the shop (optional)<textarea id="note" name="note" rows={2} maxLength={500} /></label>
        </div>
        <aside className="panel">
          <h2>Your order</h2>
          <div className={loading ? 'dim' : ''}>
            {quote && <>
              <ul className="mini">{quote.lines.map((l) => <li key={l.product + l.mode}><span>{l.qty} × {l.name} ({l.mode})</span><b>{rupees(l.total)}</b></li>)}</ul>
              {quote.days > 0 && <p className="small">{showDate(cart.rentFrom)} to {showDate(cart.rentTo)}</p>}
              <Totals q={quote} />
            </>}
          </div>
          <p className="small">{courier ? 'The shop will call to arrange payment before sending your order.' : 'Pay at the shop when you collect.'}</p>
          {[fail, error, ...(quote?.problems.map((p) => p.message) || [])].filter((m, i, a) => m && a.indexOf(m) === i).map((m) => <p key={m} className="small bad" role="alert">{m}</p>)}
          <button className="btn wide" disabled={!quote || loading || quote.problems.length > 0 || sending}>{sending ? 'Placing order…' : 'Place order'}</button>
          <Link className="small" href="/cart">Change cart</Link>
        </aside>
      </form>
    </div>
  );
}

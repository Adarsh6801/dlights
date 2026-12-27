'use client';
import { useState } from 'react';
import OrderView from '@/components/OrderView';
import { send } from '@/lib/shop';

export default function Track() {
  const [o, setO] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function find(e) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true); setError('');
    try { setO(await send('/orders/track', body)); } catch (err) { setO(null); setError(err.message); }
    setBusy(false);
  }
  return (
    <div className="page wrap">
      <title>My order</title>
      <h1>My order</h1>
      <form className="find" onSubmit={find}>
        <label>Order number<input id="code" name="code" placeholder="DL-" required maxLength={20} autoCapitalize="characters" /></label>
        <label>Mobile number<input id="phone" name="phone" type="tel" autoComplete="tel" required maxLength={18} /></label>
        <button className="btn" disabled={busy}>Find order</button>
      </form>
      {error && <p className="notice" role="alert">{error}</p>}
      {o && <OrderView o={o} />}
    </div>
  );
}

'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { priceFor, useAccount } from './Account';
import { useCart } from './Cart';
import { Dates, Qty } from './Fields';
import { countDays, countDaysLabel } from '@/lib/dates';
import { rentCost, rentText, rupees, send } from '@/lib/shop';

export default function AddToCart({ p, start }) {
  const cart = useCart();
  const { user } = useAccount();
  const canRent = p.rentPerDay != null, canBuy = p.buyPrice != null;
  const [mode, setMode] = useState(canRent && !(start === 'buy' && canBuy) ? 'rent' : 'buy');
  const [qty, setQty] = useState(1);
  const [free, setFree] = useState(null);
  const [error, setError] = useState('');
  const [added, setAdded] = useState(false);
  const { rentFrom, rentTo } = cart;
  const dated = Boolean(rentFrom && rentTo && rentTo >= rentFrom);

  useEffect(() => {
    setAdded(false); setError(''); setFree(null);
    if (mode !== 'rent' || !dated) return;
    let live = true;
    send(`/products/${p.slug}/availability?from=${rentFrom}&to=${rentTo}`)
      .then((r) => live && setFree(r.free), (e) => live && setError(e.message));
    return () => { live = false; };
  }, [mode, rentFrom, rentTo, dated, p.slug]);

  const inCart = cart.items.find((i) => i.product === p._id && i.mode === mode)?.qty || 0;
  const stock = mode === 'buy' ? p.saleStock : free;
  const left = stock == null ? null : Math.max(0, stock - inCart);
  const days = dated ? countDays(rentFrom, rentTo) : 1;
  const sum = mode === 'rent' ? rentCost(priceFor(user, p, 'rent'), p.rentPacks, days) * qty : priceFor(user, p, 'buy') * qty;
  const blocked = mode === 'rent' ? !dated || free == null || qty > left : qty > left;

  if (!canRent && !canBuy) return <p className="notice">Please ask the shop about this product.</p>;
  const add = () => {
    cart.add({ product: p._id, slug: p.slug, name: p.name, drawing: p.drawing, image: p.image, mode, qty });
    setAdded(true); setQty(1);
  };
  return (
    <div className="buybox">
      <fieldset className="switch">
        <legend className="sr">Rent or buy</legend>
        {canRent && <label><input type="radio" name="mode" checked={mode === 'rent'} onChange={() => setMode('rent')} /><span><b>Rent</b>{rentText(p, priceFor(user, p, 'rent'))}</span></label>}
        {canBuy && <label><input type="radio" name="mode" checked={mode === 'buy'} onChange={() => setMode('buy')} /><span><b>Buy</b>{rupees(priceFor(user, p, 'buy'))} each</span></label>}
      </fieldset>
      {mode === 'rent' && <Dates from={rentFrom} to={rentTo} onChange={(d) => { cart.set(d); setAdded(false); }} />}
      <div className="row spread">
        <Qty value={qty} onChange={(n) => { setQty(n); setAdded(false); }} label="Quantity" />
        <p className="sum"><b>{rupees(sum)}</b><small>{mode === 'rent' ? (dated ? `for ${countDaysLabel(rentFrom, rentTo)}` : 'for one day') : 'total'}{mode === 'rent' && p.deposit > 0 && `, plus ${rupees(p.deposit * qty)} refundable deposit`}</small></p>
      </div>
      <p className={`small ${left != null && qty > left ? 'bad' : ''}`} role="status">
        {error || (mode === 'rent' && !dated ? 'Choose your dates to check what is free.'
          : left == null ? 'Checking your dates…'
          : `${left} ${mode === 'rent' ? 'free on your dates' : 'in stock'}${inCart ? `, besides ${inCart} in your cart` : ''}`)}
      </p>
      <button type="button" className="btn wide" disabled={blocked} onClick={add}>{mode === 'rent' ? 'Add rental to cart' : 'Add to cart'}</button>
      {added && <p className="done" role="status">Added. <Link href="/cart">Go to cart</Link></p>}
    </div>
  );
}

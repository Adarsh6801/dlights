'use client';
import Link from 'next/link';
import Art from '@/components/Art';
import { Dates, Qty } from '@/components/Fields';
import Totals from '@/components/Totals';
import { rupees } from '@/lib/shop';
import { useQuote } from '@/lib/useQuote';

export default function Cart() {
  const { cart, quote, error, loading } = useQuote();
  if (!cart.ready) return <div className="page wrap"><h1>Your cart</h1></div>;
  if (!cart.items.length) return (
    <div className="page wrap narrow"><h1>Your cart is empty</h1><p className="lead">Add something to rent or buy and they will show here.</p><Link className="btn" href="/shop">See all products</Link></div>
  );
  const line = (i) => quote?.lines.find((l) => l.product === i.product && l.mode === i.mode);
  const problem = (i) => quote?.problems.find((x) => x.product === i.product && x.mode === i.mode);
  const general = quote?.problems.filter((x) => !x.product) || [];
  return (
    <div className="page wrap">
      <h1>Your cart</h1>
      <div className="split">
        <ul className="lines">
          {cart.items.map((i) => (
            <li key={i.product + i.mode}>
              <div className="tile"><Art {...i} /></div>
              <div>
                <h2><Link href={`/product/${i.slug}`}>{i.name}</Link></h2>
                <p className="small">{i.mode === 'rent' ? 'Rent' : 'Buy'}{line(i) && (i.mode === 'buy' ? `, ${rupees(line(i).price)} each` : quote.days > 0 && `, ${rupees(line(i).price)} each for ${quote.days} ${quote.days === 1 ? 'day' : 'days'}`)}</p>
                {problem(i) && <p className="small bad">{problem(i).message}</p>}
                <div className="row spread">
                  <Qty value={i.qty} onChange={(n) => cart.setQty(i, n)} label={`Quantity of ${i.name}`} />
                  <button type="button" className="link" onClick={() => cart.remove(i)}>Remove</button>
                  <b>{line(i) ? rupees(line(i).total) : ''}</b>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <aside className="panel">
          {cart.renting && <><h2>Rental dates</h2><Dates from={cart.rentFrom} to={cart.rentTo} onChange={cart.set} /></>}
          <h2>Total</h2>
          <div className={loading ? 'dim' : ''}>{quote && <Totals q={quote} />}</div>
          {[...general.map((x) => x.message), error].filter(Boolean).map((m) => <p key={m} className="small bad" role="alert">{m}</p>)}
          {quote && !quote.problems.length && !loading ? <Link className="btn wide" href="/checkout">Continue to checkout</Link>
            : <button className="btn wide" disabled>Continue to checkout</button>}
          <p className="small">Payment is made directly to the shop, not on this website.</p>
        </aside>
      </div>
    </div>
  );
}

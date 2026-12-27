import Link from 'next/link';
import Art from './Art';
import { rupees } from '@/lib/shop';

export default function ProductCard({ p, mode }) {
  return (
    <Link href={`/product/${p.slug}${mode ? `?mode=${mode}` : ''}`} className="card">
      <div className="tile"><Art {...p} /><span className="tags">{p.rentPerDay != null && <b>Rent</b>}{p.buyPrice != null && <b className="sale">Sale</b>}</span></div>
      <h3>{p.name}</h3>
      <p>
        {p.rentPerDay != null && mode !== 'buy' && <span><b>{rupees(p.rentPerDay)}</b> a day</span>}
        {p.buyPrice != null && mode !== 'rent' && <span>{p.rentPerDay != null && !mode && 'or '}<b>{rupees(p.buyPrice)}</b> to buy</span>}
      </p>
    </Link>
  );
}

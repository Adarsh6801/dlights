import Totals from './Totals';
import { rupees, showDate } from '@/lib/shop';

const steps = (o) => ['Order placed', 'Confirmed by shop', o.fulfilment === 'pickup' ? 'Ready to collect' : 'Packed', o.fulfilment === 'pickup' ? 'Collected' : 'Sent by courier', o.days ? 'Returned' : 'Completed'];
const AT = { new: 0, confirmed: 1, ready: 2, handed_over: 3, completed: 4 };

export default function OrderView({ o }) {
  return (
    <div className="split">
      <div>
        {o.status === 'cancelled' ? <p className="notice">This order was cancelled.</p>
          : <ol className="progress">{steps(o).map((s, i) => <li key={s} className={i <= AT[o.status] ? 'on' : ''} aria-current={i === AT[o.status] ? 'step' : undefined}>{s}</li>)}</ol>}
      </div>
      <aside className="panel">
        <h2>Order {o.code}</h2>
        <ul className="mini">{o.items.map((l) => <li key={l.product + l.mode}><span>{l.qty} × {l.name} ({l.mode})</span><b>{rupees(l.total)}</b></li>)}</ul>
        {o.rentFrom && <p className="small">{showDate(o.rentFrom)} to {showDate(o.rentTo)}</p>}
        <Totals q={o} />
        <p className="small">{o.paid ? 'Paid.' : 'Payment is made directly to the shop.'}</p>
      </aside>
    </div>
  );
}

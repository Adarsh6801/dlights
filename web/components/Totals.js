import { rupees } from '@/lib/shop';
export default function Totals({ q }) {
  return (
    <dl className="totals">
      <div><dt>Items</dt><dd>{rupees(q.subtotal)}</dd></div>
      {q.discount > 0 && <div><dt>Discount</dt><dd>−{rupees(q.discount)}</dd></div>}
      {q.depositTotal > 0 && <div><dt>Refundable deposit</dt><dd>{rupees(q.depositTotal)}</dd></div>}
      {q.courierFee > 0 && <div><dt>Courier</dt><dd>{rupees(q.courierFee)}</dd></div>}
      <div className="grand"><dt>To pay</dt><dd>{rupees(q.total)}</dd></div>
    </dl>
  );
}

'use client';
import { countDaysLabel } from '@/lib/dates';
import { todayStr } from '@/lib/shop';

export function Dates({ from, to, onChange }) {
  return (
    <div className="dates">
      <label>First day<input id="rent-from" type="date" min={todayStr()} value={from} onChange={(e) => onChange({ rentFrom: e.target.value, rentTo: to && to < e.target.value ? e.target.value : to })} /></label>
      <label>Return day<input id="rent-to" type="date" min={from || todayStr()} value={to} onChange={(e) => onChange({ rentFrom: from, rentTo: e.target.value })} /></label>
      {from && to && to >= from && <p className="small">{countDaysLabel(from, to)}, counting both days</p>}
    </div>
  );
}

export function Qty({ value, onChange, label }) {
  const set = (n) => onChange(Math.max(1, Math.min(500, n || 1)));
  return (
    <div className="qty" role="group" aria-label={label}>
      <button type="button" onClick={() => set(value - 1)} disabled={value <= 1} aria-label="One less">−</button>
      <input type="number" inputMode="numeric" min="1" max="500" value={value} aria-label={label} onChange={(e) => set(parseInt(e.target.value, 10))} />
      <button type="button" onClick={() => set(value + 1)} aria-label="One more">+</button>
    </div>
  );
}

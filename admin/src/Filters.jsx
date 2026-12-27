import { useCallback, useEffect, useRef, useState } from 'react';
import { api, rupees, today } from './api.js';

const shift = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
const TIMES = {
  today: ['Today', (t) => [t, t]],
  week: ['Last 7 days', (t) => [shift(t, -6), t]],
  month: ['This month', (t) => [t.slice(0, 8) + '01', t]],
  last: ['Last month', (t) => { const end = shift(t.slice(0, 8) + '01', -1); return [end.slice(0, 8) + '01', end]; }],
  dates: ['Choose dates', (t, f) => [f.from, f.to]],
};
const PAGE = 50;

/** A filtered list whose filters live in the address, so Back returns to the same view. `tab` names the filter shown as tabs. */
export function useList(page, query, tab, first) {
  const [f, setF] = useState(() => { const { open, ...rest } = Object.fromEntries(new URLSearchParams(query)); return rest; });
  const [open, setOpen] = useState(() => new URLSearchParams(query).get('open'));
  const [data, setData] = useState(null);
  const [limit, setLimit] = useState(PAGE);
  const [error, setError] = useState('');
  const opened = useRef(open), turn = useRef(0);
  opened.current = open;

  const load = useCallback(async () => {
    const mine = ++turn.current, { when, from, to, ...rest } = f;
    const [a, b] = TIMES[when]?.[1](today(), f) || [];
    const ask = new URLSearchParams(Object.entries({ ...rest, from: a, to: b, limit, keep: opened.current }).filter(([, v]) => v));
    try { const d = await api(`/${page}?${ask}`); if (mine === turn.current) { setData(d); setError(''); } }
    catch (e) { if (mine === turn.current) setError(e.message); }
  }, [f, limit, page]);
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => { clearInterval(t); turn.current++; }; }, [load]);
  useEffect(() => {
    const at = new URLSearchParams(Object.entries({ ...f, open }).filter(([, v]) => v)).toString();
    history.replaceState(null, '', `#${page}${at && '?' + at}`);
  }, [f, open, page]);

  // coming from another page, bring the chosen row into view once
  const arrived = useRef(!open);
  useEffect(() => { if (data && !arrived.current) { arrived.current = true; document.getElementById(open)?.scrollIntoView({ block: 'center' }); } }, [data]);

  const set = (patch) => { setOpen(null); setLimit(PAGE); setF((x) => ({ ...x, ...patch })); };
  return { f, set, tab, now: f[tab] || first, data, error, setError, load, open, setOpen, more: () => setLimit((n) => n + PAGE), clear: () => { setOpen(null); setLimit(PAGE); setF(f[tab] ? { [tab]: f[tab] } : {}); } };
}

/** Tabs with counts, a search box and drop-down filters. `picks` is [key, label, [[value, name], ...]]; the first value is "no filter". */
export default function Filters({ list, tabs, picks, find, when, noun }) {
  const { f, set, tab, now, data } = list;
  const [q, setQ] = useState(f.q || '');
  const [shown, setShown] = useState(false); // on a phone the drop-downs are folded away
  useEffect(() => { if (q.trim() === (f.q || '')) return; const t = setTimeout(() => set({ q: q.trim() }), 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => { if (!f.q) setQ(''); }, [f.q]);
  const all = [...picks, ['when', when, [['', 'Any time'], ...Object.entries(TIMES).map(([k, [n]]) => [k, n])]]];
  const used = all.filter(([k, , o]) => k !== 'sort' && o.some(([v]) => v && v === f[k])).length;
  return (
    <div className="filters">
      <div className="tabs" role="group" aria-label={`Which ${noun}s`}>{tabs.map(([k, n]) => (
        <button key={k} type="button" aria-pressed={now === k} onClick={() => set({ [tab]: k, only: '', method: '' })}>{n}<i>{data?.counts[k] ?? ''}</i></button>))}</div>
      <div className={`picks ${shown ? 'shown' : ''}`}>
        <input type="search" aria-label={find} placeholder={find} value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="second fold" aria-expanded={shown} onClick={() => setShown(!shown)}>Filters{used > 0 && ` (${used})`}</button>
        {all.map(([k, label, options]) => (
          <label key={k} className={k !== 'sort' && f[k] ? 'on' : ''}>{label}<select id={`f-${k}`} value={options.some(([v]) => v === f[k]) ? f[k] : ''} onChange={(e) => set({ [k]: e.target.value, ...(k === 'when' && { from: '', to: '' }) })}>{options.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>))}
        {f.when === 'dates' && <>
          <label>From<input id="f-from" type="date" max={f.to || undefined} value={f.from || ''} onChange={(e) => set({ from: e.target.value })} /></label>
          <label>To<input id="f-to" type="date" min={f.from || undefined} value={f.to || ''} onChange={(e) => set({ to: e.target.value })} /></label></>}
      </div>
      {data && <p className="found" role="status"><span><b>{data.total}</b> {noun}{data.total !== 1 && 's'}{data.amount > 0 && <>, <b>{rupees(data.amount)}</b>{now === 'all' && !f.only && data.counts.cancelled > 0 && ' without the cancelled ones'}</>}</span>
        {(used > 0 || f.q) && <button type="button" className="plain" onClick={() => { setQ(''); list.clear(); }}>Clear filters</button>}</p>}
    </div>
  );
}

export function More({ list }) {
  const n = list.data?.orders.length || 0;
  return n >= PAGE && n < list.data.total ? <button className="second" onClick={list.more}>Show more</button> : null;
}

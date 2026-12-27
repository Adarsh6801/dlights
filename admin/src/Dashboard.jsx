import { useCallback, useEffect, useRef, useState } from 'react';
import { api, day, rupees } from './api.js';

const PERIODS = { '7d': ['7 days', 'the 7 days before'], '30d': ['30 days', 'the 30 days before'], '13w': ['13 weeks', 'the 13 weeks before'], '12m': ['12 months', 'the same months a year earlier'] };
const long = (d, o) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { timeZone: 'UTC', ...o });
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const LIST = 4; // names shown for a day before "more"

export default function Dashboard() {
  const [period, setPeriod] = useState('30d');
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async (live) => {
    try { const next = await api('/dashboard?period=' + period); if (live.on) { setD(next); setError(''); } }
    catch (e) { if (live.on) setError(e.message); }
  }, [period]);
  useEffect(() => {
    const live = { on: true };
    load(live);
    const t = setInterval(() => load(live), 60000);
    return () => { live.on = false; clearInterval(t); };
  }, [load]);

  if (!d) return <><h1>Today</h1>{error && <p className="bad" role="alert">{error}</p>}</>;
  const { now, money } = d;
  return (
    <>
      <div className="head"><div><h1>Today</h1><p className="hint">{long(d.today, { weekday: 'long', day: 'numeric', month: 'long' })}</p></div><a className="button" href="#new-order">New order</a></div>
      {error && <p className="bad" role="alert">{error} The figures below may be out of date.</p>}
      <div className="now">
        <Job n={now.late} to="status=out&only=late" label="late to return" none="Nothing is late" tone="late" />
        <Job n={now.fresh} to="status=pending&only=new" label="new to confirm" none="No new orders" tone="fresh" />
        <Job n={now.toPack} to="status=pending&only=todo" label="to pack or hand over" none="Nothing to pack" />
        <Job n={now.dueBack} to="status=out&only=due" label="due back today" none="Nothing due back today" />
      </div>
      <div className="lists">
        <List title="Pending returns" none="No lights are with customers." to="orders?status=out&mode=rent" data={d.pending.returns} line={(o) => <small className={o.rentTo < d.today ? 'bad' : ''}>{o.rentTo < d.today ? `Late, expected ${day(o.rentTo)}` : o.rentTo === d.today ? 'Expected today' : `Expected ${day(o.rentTo)}`}</small>} side={(o) => o.phone} />
        <List title="Pending orders" none="No orders are waiting." to="orders?status=pending" data={d.pending.orders} line={(o) => <small>{o.rentFrom ? `Rent from ${day(o.rentFrom)}` : `Buy, ordered ${day(o.placed)}`}</small>} side={(o) => STEP[o.status]} />
        <List title="Invoices not closed" none="Every invoice is closed." to="invoices?state=open" data={d.pending.invoices} line={(o) => <small>{o.invoice}, {day(o.issued)}</small>} side={(o) => rupees(o.total)} />
      </div>
      {!d.setup.order && <Setup s={d.setup} />}
      <Week days={d.week} />
      <div className="trio">
        <section className="card"><h2>Money</h2>
          <a className="figure" href="#orders?only=unpaid"><span>To collect</span><b>{rupees(money.owed)}</b><small>{money.owedOrders ? `${count(money.owedOrders, 'order')} not paid, deposits included` : 'Every confirmed order is paid'}</small></a>
          <a className="figure" href="#orders?only=deposits"><span>Deposits you hold</span><b>{rupees(money.held)}</b><small>{money.heldOrders ? `To give back on ${count(money.heldOrders, 'order')}` : 'No deposits to give back'}</small></a>
        </section>
        <section className="card"><h2>Rental lights out now</h2>
          {d.rental.own ? <><p className="hint">{d.rental.out} of {d.rental.own} pieces are with customers</p>
            <ul className="meters">{d.rental.products.map((p) => <li key={p.id}><span>{p.name}</span><b>{p.out} of {p.own}</b><i className="track"><i style={{ width: `${Math.min(100, (p.out / p.own) * 100)}%` }} /></i></li>)}</ul></>
            : <p className="hint">Products for rent appear here once they have a rental quantity.</p>}
        </section>
        <section className="card"><h2>Running low to sell</h2>
          {d.low.length ? <ul className="low">{d.low.slice(0, 6).map((p) => <li key={p.id}><span>{p.name}</span><b className={p.left ? '' : 'bad'}>{p.left ? `${p.left} left` : 'Sold out'}</b></li>)}</ul> : <p className="hint">Every product for sale has 3 or more left.</p>}
          {d.low.length > 0 && <a className="more" href="#products">{d.low.length > 6 ? `See all ${d.low.length} in products` : 'Update quantities'}</a>}
        </section>
      </div>
      <Sales s={d.sales} period={period} setPeriod={setPeriod} />
      {d.setup.order && <Setup s={d.setup} />}
    </>
  );
}

const STEP = { new: 'To confirm', confirmed: 'To pack', ready: 'To hand over' };
const List = ({ title, none, to, data, line, side }) => (
  <section className="card"><h2>{title}{data.total > 0 && ` (${data.total})`}</h2>
    {data.orders.length ? <ul>{data.orders.map((o) => <li key={o.id}><a href={`#${to}&open=${o.id}`}><span><b>{o.name}</b>{line(o)}</span><span>{side(o)}</span></a></li>)}</ul> : <p className="hint">{none}</p>}
    {data.total > data.orders.length && <a className="more" href={'#' + to}>See all {data.total}</a>}
  </section>
);
const Job = ({ n, to, label, none, tone = '' }) => (
  <a href={'#orders?' + to} className={n ? tone : 'calm'}><b>{n}</b><span>{n ? label : none}</span></a>
);

function Setup({ s }) {
  const steps = [
    [s.contact, 'Add the shop phone and address', 'settings'],
    [s.owner, 'Add the owner details', 'settings'],
    [s.products > 0 && s.photos === s.products, s.products ? `Add your own product photos (${s.photos} of ${s.products} done)` : 'Add your products', 'products'],
    [s.work, 'Add photos of houses and functions you have lit', 'works'],
    [s.blog, 'Publish a first blog post', 'posts'],
  ];
  const left = steps.filter(([done]) => !done);
  if (!left.length) return null;
  return (
    <section className="card setup"><h2>Finish setting up the shop</h2>
      <ul>{left.map(([, text, to]) => <li key={text}><a href={'#' + to}>{text}</a></li>)}</ul>
    </section>
  );
}

function Week({ days }) {
  const quiet = days.every((d) => !d.out.length && !d.back.length);
  return (
    <section className="card"><div className="head"><h2>Rentals this week</h2><p className="key"><span><Arrow />Going out</span><span><Arrow back />Coming back</span></p></div>
      {quiet ? <p className="hint">No rentals go out or come back in the next 7 days.</p> : (
        <ol className="week">{days.map((d, i) => (
          <li key={d.day} className={d.out.length || d.back.length ? '' : 'free'}>
            <h3>{i === 0 ? 'Today' : long(d.day, { weekday: 'short' })}<small>{day(d.day)}</small></h3>
            <Moves list={d.out} /><Moves list={d.back} back />
            {!d.out.length && !d.back.length && <span className="hint">Free</span>}
          </li>))}</ol>)}
    </section>
  );
}
const Arrow = ({ back }) => <svg className={back ? 'arrow back' : 'arrow'} viewBox="0 0 16 16" aria-hidden="true"><path d={back ? 'M13 8H3m4-4L3 8l4 4' : 'M3 8h10M9 4l4 4-4 4'} /></svg>;
function Moves({ list, back }) {
  const [all, setAll] = useState(false);
  return <>
    {(all ? list : list.slice(0, LIST)).map((o) => (
      <a key={o.id} className="move" href={`#orders?open=${o.id}`}><Arrow back={back} /><span><span className="sr">{back ? 'Coming back: ' : 'Going out: '}</span>{o.name}{o.late && <small className="bad">Should have gone out</small>}{!back && !o.late && o.courier && <small>By courier</small>}</span></a>))}
    {!all && list.length > LIST && <button className="plain small" onClick={() => setAll(true)}>{list.length - LIST} more {back ? 'back' : 'out'}</button>}
  </>;
}

function Sales({ s, period, setPeriod }) {
  const total = s.rent + s.sale, diff = total - s.before, [, than] = PERIODS[s.period];
  const change = !s.before ? (total ? `Nothing sold in ${than}` : '') : diff === 0 ? `Same as ${than}` : `${rupees(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than ${than}`;
  const best = Math.max(1, ...s.top.map((p) => p.rent + p.sale));
  return (
    <section className="card sales" aria-busy={s.period !== period}>
      <div className="head"><h2>Sales</h2><div className="chips" role="group" aria-label="Period">{Object.entries(PERIODS).map(([k, [n]]) => <button key={k} aria-pressed={period === k} onClick={() => setPeriod(k)}>{n}</button>)}</div></div>
      <div className="split">
        <div>
          <p className="hero"><b>{rupees(total)}</b><span>{count(s.orders, 'order')}{change && <small>{change}</small>}</span></p>
          <p className="key"><span><i className="rent" />Rent {rupees(s.rent)}</span><span><i className="sale" />Sale {rupees(s.sale)}</span></p>
          {total ? <Chart bars={s.bars} period={s.period} /> : <p className="empty">Sales appear here as a chart when orders come in.</p>}
        </div>
        <div className="top"><h3>Top products</h3>
          {s.top.length ? <ol>{s.top.map((p) => <li key={p.product}><span>{p.name}</span><b>{rupees(p.rent + p.sale)}</b>
            <i className="bar" title={`Rent ${rupees(p.rent)}, sale ${rupees(p.sale)}`}>{p.rent > 0 && <i className="rent" style={{ width: `${(p.rent / best) * 100}%` }} />}{p.sale > 0 && <i className="sale" style={{ width: `${(p.sale / best) * 100}%` }} />}</i></li>)}</ol> : <p className="hint">No orders in this period.</p>}
        </div>
      </div>
      <p className="hint">Counts every order placed, except cancelled ones, after discounts. Deposits and courier charges are not included.</p>
    </section>
  );
}

const short = (n, big) => (n >= 100000 ? `₹${+(n / 100000).toFixed(2)}L` : big && n ? `₹${+(n / 1000).toFixed(1)}K` : rupees(n));
/** Round steps that cover the tallest bar. */
function scale(max) {
  const raw = max / 4, unit = 10 ** Math.floor(Math.log10(Math.max(raw, 1)));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * unit).find((k) => k >= raw && Number.isInteger(k)) || unit * 10;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}

function Chart({ bars, period }) {
  const [at, setAt] = useState(null);
  const plot = useRef(null);
  const max = Math.max(...bars.map((b) => b.rent + b.sale)), ticks = scale(max), top = ticks.at(-1), n = bars.length;
  const name = (b) => (period === '12m' ? long(b.from, { month: 'long', year: 'numeric' }) : period === '13w' ? `${day(b.from)} to ${day(b.to)}` : long(b.from, { weekday: 'short', day: 'numeric', month: 'short' }));
  const label = (b) => (period === '12m' ? long(b.from, { month: 'short' }) : period === '7d' ? long(b.from, { weekday: 'short' }) : day(b.from));
  const every = { '30d': 7, '13w': 4, '12m': 1, '7d': 1 }[period];
  const point = (e) => { const r = plot.current.getBoundingClientRect(); setAt(Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / r.width) * n)))); };
  const key = (e) => {
    const go = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (e.key === 'Escape') setAt(null);
    if (go) { e.preventDefault(); setAt((i) => Math.max(0, Math.min(n - 1, (i ?? (go > 0 ? -1 : n)) + go))); }
  };
  const b = at != null && bars[at];
  return (
    <>
      <div className={`chart p${period}`}>
        <div className="ticks" aria-hidden="true">{ticks.map((t) => <span key={t} style={{ bottom: `${(t / top) * 100}%` }}>{short(t, top >= 10000)}</span>)}</div>
        <div className="plot" ref={plot} tabIndex={0} role="group" aria-label="Sales chart. Use the left and right arrow keys to read each bar." onPointerMove={point} onPointerDown={point} onPointerLeave={(e) => e.pointerType === 'mouse' && setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}>
          {ticks.map((t) => <hr key={t} style={{ bottom: `${(t / top) * 100}%` }} />)}
          {bars.map((x, i) => (
            <div key={x.from} className={`col ${at === i ? 'on' : ''}`}><div style={{ height: `${((x.rent + x.sale) / top) * 100}%` }}>
              {x.sale > 0 && <i className="sale" style={{ flexGrow: x.sale }} />}{x.rent > 0 && <i className="rent" style={{ flexGrow: x.rent }} />}</div></div>))}
          {b && <div className="tip" style={{ left: `${((at + 0.5) / n) * 100}%`, translate: `${-((at + 0.5) / n) * 100}% 0` }} aria-hidden="true"><small>{name(b)}</small><b>{rupees(b.rent + b.sale)}</b><span><i className="rent" /><b>{rupees(b.rent)}</b> rent</span><span><i className="sale" /><b>{rupees(b.sale)}</b> sale</span><small>{count(b.orders, 'order')}</small></div>}
        </div>
        <div className="days" aria-hidden="true">{bars.map((x, i) => <span key={x.from}>{(n - 1 - i) % every === 0 && label(x)}</span>)}</div>
        <span className="sr" role="status">{b && `${name(b)}: ${rupees(b.rent)} rent, ${rupees(b.sale)} sale, ${count(b.orders, 'order')}`}</span>
      </div>
      <details><summary>See as a table</summary><div className="scroll"><table><thead><tr><th>{period === '12m' ? 'Month' : period === '13w' ? 'Week' : 'Day'}</th><th>Rent</th><th>Sale</th><th>Orders</th></tr></thead>
        <tbody>{bars.map((x) => <tr key={x.from}><td>{name(x)}</td><td>{rupees(x.rent)}</td><td>{rupees(x.sale)}</td><td>{x.orders}</td></tr>).reverse()}</tbody></table></div></details>
    </>
  );
}

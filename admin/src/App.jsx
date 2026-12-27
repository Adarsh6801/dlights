import { useEffect, useState } from 'react';
import { api } from './api.js';
import Dashboard from './Dashboard.jsx';
import Orders from './Orders.jsx';
import Invoices from './Invoices.jsx';
import NewOrder from './NewOrder.jsx';
import Products from './Products.jsx';
import Categories from './Categories.jsx';
import Customers from './Customers.jsx';
import Posts from './Posts.jsx';
import Works from './Works.jsx';
import Settings from './Settings.jsx';

const PAGES = {
  home: ['Home', Dashboard, 'M4 11l8-7 8 7v9h-5v-6H9v6H4z'],
  orders: ['Orders', Orders, 'M5 8h14l-1 13H6zM9 11V7a3 3 0 0 1 6 0v4'],
  invoices: ['Invoices', Invoices, 'M5 3h9l5 5v13H5zM14 3v5h5M9 13h6M9 17h4'],
  products: ['Products', Products, 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8'],
  customers: ['Customers', Customers, 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-5 4-7 8-7s8 2 8 7'],
  works: ['Our work', Works, 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01'],
  posts: ['Blog', Posts, 'M5 4h14v16H5zM9 8h6M9 12h6M9 16h3'],
  settings: ['Shop', Settings, 'M4 10v11h16V10M3 10l2-6h14l2 6zM10 21v-6h4v6'],
};
const ALL = { ...PAGES, categories: ['Categories', Categories], 'new-order': ['New order', NewOrder] };
const PARENT = { 'new-order': 'orders', categories: 'products' };
const here = () => { const hash = location.hash.slice(1); return ALL[hash.split('?')[0]] ? hash : 'home'; }; // a page, then what to show on it: orders?status=new

export default function App() {
  const [user, setUser] = useState(undefined);
  const [place, setPlace] = useState(here);
  const [page, query] = place.split('?');
  const [visit, setVisit] = useState(0); // tapping the open tab again returns to its list
  useEffect(() => {
    api('/me').then(setUser, () => setUser(null));
    const out = () => setUser(null), move = () => { setPlace(here()); window.scrollTo(0, 0); };
    window.addEventListener('signed-out', out); window.addEventListener('hashchange', move);
    return () => { window.removeEventListener('signed-out', out); window.removeEventListener('hashchange', move); };
  }, []);
  if (user === undefined) return null;
  if (!user) return <Login onDone={setUser} />;
  const Page = ALL[page][1];
  return (
    <div className="shell">
      <header><b><img src="/admin/mark.svg" alt="" />Shop admin</b><a href="/" target="_blank" rel="noreferrer">See shop</a>
        <button className="plain" onClick={() => api('/logout', { method: 'POST' }).then(() => setUser(null))}>Sign out</button></header>
      <nav aria-label="Main">{Object.entries(PAGES).map(([k, [label, , icon]]) => (
        <a key={k} href={'#' + k} onClick={() => k === place && setVisit((n) => n + 1)} aria-current={k === (PARENT[page] || page) ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>{label}</a>))}</nav>
      <main><Page key={place + visit} query={query} /></main>
    </div>
  );
}

function Login({ onDone }) {
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    setError('');
    try { onDone(await api('/login', { method: 'POST', body: Object.fromEntries(new FormData(e.currentTarget)) })); }
    catch (err) { setError(err.message); }
  };
  return (
    <div className="login"><form onSubmit={submit}>
      <img src="/admin/logo-horizontal.svg" alt="D Lights" />
      <h1>Shop admin</h1>
      <label>Username<input id="username" name="username" autoComplete="username" autoCapitalize="none" required /></label>
      <label>Password<input id="password" name="password" type="password" autoComplete="current-password" required /></label>
      {error && <p className="bad" role="alert">{error}</p>}
      <button>Sign in</button>
    </form></div>
  );
}

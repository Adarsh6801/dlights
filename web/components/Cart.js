'use client';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const Ctx = createContext(null);
export const useCart = () => useContext(Ctx);
const KEY = 'dlights-cart';
const empty = { items: [], rentFrom: '', rentTo: '', fulfilment: 'pickup' };

export function CartProvider({ children }) {
  const [cart, setCart] = useState(empty);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const load = (raw) => {
      try {
        const saved = JSON.parse(raw);
        if (Array.isArray(saved?.items)) setCart({ ...empty, ...saved });
      } catch { /* start with an empty cart */ }
    };
    try { load(localStorage.getItem(KEY)); } catch { /* storage blocked */ }
    setReady(true);
    const other = (e) => e.key === KEY && load(e.newValue);
    window.addEventListener('storage', other);
    return () => window.removeEventListener('storage', other);
  }, []);
  useEffect(() => {
    if (ready) try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch { /* storage blocked */ }
  }, [cart, ready]);

  const value = useMemo(() => {
    const same = (a, b) => a.product === b.product && a.mode === b.mode;
    return {
      ...cart, ready,
      count: cart.items.reduce((s, i) => s + i.qty, 0),
      renting: cart.items.some((i) => i.mode === 'rent'),
      set: (patch) => setCart((c) => ({ ...c, ...patch })),
      add: (item) => setCart((c) => ({
        ...c,
        items: c.items.some((i) => same(i, item))
          ? c.items.map((i) => (same(i, item) ? { ...i, qty: Math.min(500, i.qty + item.qty) } : i))
          : [...c.items, item],
      })),
      setQty: (item, qty) => setCart((c) => ({ ...c, items: c.items.map((i) => (same(i, item) ? { ...i, qty } : i)) })),
      remove: (item) => setCart((c) => ({ ...c, items: c.items.filter((i) => !same(i, item)) })),
      clear: () => setCart(empty),
    };
  }, [cart, ready]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

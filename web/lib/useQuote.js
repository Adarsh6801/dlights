'use client';
import { useEffect, useState } from 'react';
import { useAccount } from '@/components/Account';
import { useCart } from '@/components/Cart';
import { send } from './shop';

export const orderBody = (cart) => ({
  items: cart.items.map(({ product, mode, qty }) => ({ product, mode, qty })),
  fulfilment: cart.fulfilment,
  rentFrom: (cart.renting && cart.rentFrom) || null,
  rentTo: (cart.renting && cart.rentTo) || null,
});

/** Current prices and availability for the cart, straight from the server. */
export function useQuote() {
  const cart = useCart();
  const { user } = useAccount();
  const [state, setState] = useState({ quote: null, error: '', loading: true });
  const [again, setAgain] = useState(0);
  const key = JSON.stringify(orderBody(cart));
  useEffect(() => {
    if (!cart.ready || !cart.items.length) return;
    let live = true;
    setState((s) => ({ ...s, loading: true }));
    const wait = setTimeout(() => {
      send('/orders/quote', JSON.parse(key)).then(
        (quote) => live && setState({ quote, error: '', loading: false }),
        (e) => live && setState({ quote: null, error: e.message, loading: false }),
      );
    }, 200);
    return () => { live = false; clearTimeout(wait); };
  }, [key, cart.ready, cart.items.length, again, user]);
  return { cart, ...state, refresh: () => setAgain((n) => n + 1) };
}

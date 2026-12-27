'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { send } from '@/lib/shop';

const Ctx = createContext(null);
export const useAccount = () => useContext(Ctx);

/** user is undefined while loading, null when signed out. */
export function AccountProvider({ children }) {
  const [user, setUser] = useState(undefined);
  const refresh = useCallback(() => send('/account/me').then(setUser, () => setUser(null)), []);
  useEffect(() => { refresh(); }, [refresh]);
  const signOut = async () => { await send('/account/logout', {}); setUser(null); };
  return <Ctx.Provider value={{ user, setUser, refresh, signOut }}>{children}</Ctx.Provider>;
}

/** This customer's price if the shop has set one, otherwise the usual price. */
export const priceFor = (user, p, mode) => {
  const field = mode === 'rent' ? 'rentPerDay' : 'buyPrice';
  return user?.prices?.find((x) => x.product === p._id)?.[field] ?? p[field];
};

import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { api, getToken, setToken, setUnauthorizedHandler } from '../lib/api';
import { piAuthenticate, flushIncompletePayments, inPiBrowser } from '../lib/pi';

export type User = { id: string; username: string; displayName: string | null; email: string | null; phone: string | null; city: string | null; role: 'client' | 'trainer' | 'admin' };
export type Settings = { appName: string; tagline: string; about: string; contactEmail: string; contactPhone: string; contactAddress: string; facebookUrl: string; whatsapp: string; quoteFeePi: string; piNetwork?: string };
export type CartLine = { productId: string; qty: number; name: string; pricePi: number; image?: string; availability: string; stockQty: number; slug: string };

type Ctx = {
  user: User | null; ready: boolean; settings: Settings; unread: number;
  login: () => Promise<boolean>; logout: () => void; setUser: (u: User) => void; refreshUnread: () => void;
  cart: CartLine[]; addToCart: (l: CartLine) => void; setQty: (id: string, qty: number) => void; removeFromCart: (id: string) => void; clearCart: () => void;
  toast: (msg: string, kind?: 'ok' | 'error') => void;
  toasts: { id: number; msg: string; kind: string }[];
};

const DEFAULT_SETTINGS: Settings = { appName: 'MÉTIERS-COMMERCE ET FOURNITURES DE PAGNES TISSÉS-TRICOTÉS/ B-B', tagline: 'Le textile, notre passion !', about: '', contactEmail: '', contactPhone: '', contactAddress: '', facebookUrl: '', whatsapp: '', quoteFeePi: '1' };
const AppCtx = createContext<Ctx>(null as any);
export const useApp = () => useContext(AppCtx);

const loadCart = (): CartLine[] => { try { return JSON.parse(localStorage.getItem('tm_cart') || '[]'); } catch { return []; } };

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [unread, setUnread] = useState(0);
  const [cart, setCart] = useState<CartLine[]>(loadCart);
  const [toasts, setToasts] = useState<{ id: number; msg: string; kind: string }[]>([]);

  const toast = useCallback((msg: string, kind: 'ok' | 'error' = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  const refreshUnread = useCallback(() => {
    if (!getToken()) return setUnread(0);
    api.get('/notifications').then((r) => setUnread(r.unread)).catch(() => {});
  }, []);

  const logout = useCallback(() => { setToken(null); setUserState(null); setUnread(0); }, []);
  useEffect(() => { setUnauthorizedHandler(logout); }, [logout]);

  const login = useCallback(async () => {
    try {
      const accessToken = await piAuthenticate();
      const r = await api.post('/auth/pi', { accessToken });
      setToken(r.token); setUserState(r.user);
      const n = await flushIncompletePayments();
      if (n) toast('Un paiement précédent a été vérifié.');
      refreshUnread();
      return true;
    } catch (e: any) {
      toast(e?.message || 'Connexion impossible.', 'error');
      return false;
    }
  }, [toast, refreshUnread]);

  // Au démarrage : réglages publics, restauration de session, sinon connexion Pi automatique dans le Pi Browser
  useEffect(() => {
    api.get('/settings/public').then(setSettings).catch(() => {});
    (async () => {
      if (getToken()) {
        try { const r = await api.get('/me'); setUserState(r.user); refreshUnread(); setReady(true); return; } catch { setToken(null); }
      }
      setReady(true); // ne jamais bloquer l'affichage sur la connexion Pi
      if (inPiBrowser()) login();
    })();
    // eslint-disable-next-line
  }, []);

  useEffect(() => { document.title = settings.appName; }, [settings.appName]);
  useEffect(() => { try { localStorage.setItem('tm_cart', JSON.stringify(cart)); } catch { /* ignore */ } }, [cart]);

  const addToCart = (l: CartLine) => setCart((c) => {
    const ex = c.find((x) => x.productId === l.productId);
    const max = l.availability === 'in_stock' ? l.stockQty : 99;
    if (ex) return c.map((x) => (x.productId === l.productId ? { ...x, qty: Math.min(x.qty + l.qty, max), stockQty: l.stockQty, pricePi: l.pricePi } : x));
    return [...c, { ...l, qty: Math.min(l.qty, max) }];
  });
  const setQty = (id: string, qty: number) => setCart((c) => c.map((x) => (x.productId === id ? { ...x, qty: Math.max(1, Math.min(qty, x.availability === 'in_stock' ? x.stockQty : 99)) } : x)));
  const removeFromCart = (id: string) => setCart((c) => c.filter((x) => x.productId !== id));
  const clearCart = () => setCart([]);

  const value = useMemo<Ctx>(() => ({
    user, ready, settings, unread, login, logout, setUser: setUserState, refreshUnread,
    cart, addToCart, setQty, removeFromCart, clearCart, toast, toasts,
  }), [user, ready, settings, unread, cart, toasts, login, logout, refreshUnread, toast]);

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

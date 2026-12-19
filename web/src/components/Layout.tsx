import { ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useApp } from '../state/app';
import Logo from './Logo';
import { inPiBrowser } from '../lib/pi';
import LangSwitch from './LangSwitch';

const I = ({ d, ...p }: { d: string }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}><path d={d} /></svg>
);
const ICONS = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  learn: 'M2 9l10-5 10 5-10 5-10-5zM6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5',
  shop: 'M5 8h14l-1 12H6L5 8zM9 8a3 3 0 016 0',
  service: 'M4 20l9-9M14 4l6 6-3 3-6-6 3-3zM3 21l3-1',
  activity: 'M5 4h14v16H5zM9 9h6M9 13h6M9 17h3',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  bell: 'M6 9a6 6 0 1112 0c0 6 2 7 2 7H4s2-1 2-7zM10 20a2 2 0 004 0',
  cart: 'M3 4h3l2 12h10l2-8H7M10 20h.01M17 20h.01',
  promo: 'M3 11v2a1 1 0 001 1h2l5 4V6L6 10H4a1 1 0 00-1 1zM15 9a4 4 0 010 6M18 6a8 8 0 010 12',
};

const NAV: [string, string, keyof typeof ICONS][] = [
  ['/', 'Accueil', 'home'], ['/learn', 'Atelier', 'learn'], ['/shop', 'Boutique', 'shop'],
  ['/services', 'Prestations', 'service'], ['/activities', 'Mes activités', 'activity'], ['/profile', 'Profil', 'user'],
];

export default function Layout() {
  const { settings, cart, unread, user, toasts } = useApp();
  const { pathname } = useLocation();
  const count = cart.reduce((n, l) => n + l.qty, 0);
  return (
    <div className="flex min-h-screen flex-col pb-[76px] md:pb-0">
      <header className="sticky top-0 z-40 border-b border-linen-300/70 bg-linen-100/90 backdrop-blur">
        <div className="container-x flex h-16 items-center justify-between gap-4">
          <Link to="/" aria-label="Accueil"><Logo name={settings.appName} /></Link>
          <nav className="hidden md:flex items-center gap-1">
            {NAV.map(([to, label]) => (
              <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `rounded-full px-4 py-2 text-sm font-medium transition ${isActive ? 'bg-indigo-800 text-linen-50' : 'text-bark-700 hover:bg-white'}`}>{label}</NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-1">
            <span className="mr-1 hidden min-[380px]:inline-flex"><LangSwitch /></span>
            <Link to="/marketing" className="rounded-full p-2.5 text-madder-500 hover:bg-white" aria-label="Offres et actualités"><I d={ICONS.promo} /></Link>
            <Link to="/notifications" className="relative rounded-full p-2.5 text-indigo-800 hover:bg-white" aria-label="Notifications">
              <I d={ICONS.bell} />{unread > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-madder-500 px-1 text-[10px] font-bold text-white">{unread > 9 ? '9+' : unread}</span>}
            </Link>
            <Link to="/cart" className="relative rounded-full p-2.5 text-indigo-800 hover:bg-white" aria-label="Panier">
              <I d={ICONS.cart} />{count > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-ochre-400 px-1 text-[10px] font-bold text-bark-900">{count}</span>}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1" key={pathname}><Outlet /></main>
      <Footer />

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-linen-300 bg-white/95 backdrop-blur md:hidden safe-bottom" aria-label="Navigation principale">
        <ul className="grid grid-cols-6">
          {NAV.map(([to, label, icon]) => (
            <li key={to}>
              <NavLink to={to} end={to === '/'} className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium ${isActive ? 'text-madder-500' : 'text-bark-500'}`}>
                <I d={ICONS[icon]} /><span className="leading-tight">{label === 'Mes activités' ? 'Activités' : label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="pointer-events-none fixed inset-x-0 top-20 z-[60] flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <div key={t.id} className={`pointer-events-auto rounded-xl px-4 py-3 text-sm font-medium shadow-card ${t.kind === 'error' ? 'bg-madder-600 text-white' : 'bg-indigo-800 text-linen-50'}`}>{t.msg}</div>
        ))}
      </div>
    </div>
  );
}

function Footer(): JSX.Element {
  const { settings, user } = useApp();
  return (
    <footer className="mt-10 bg-indigo-900 text-linen-200">
      <div className="container-x grid gap-8 py-10 md:grid-cols-3">
        <div><Logo name={settings.appName} light big /><p className="mt-3 text-sm text-linen-300">{settings.tagline}</p></div>
        <div className="text-sm"><p className="mb-2 font-semibold text-linen-50">Contact</p>
          {settings.contactPhone && <p>{settings.contactPhone}</p>}
          {settings.contactEmail && <p>{settings.contactEmail}</p>}
          {settings.contactAddress && <p>{settings.contactAddress}</p>}
          {settings.whatsapp && <p>WhatsApp : {settings.whatsapp}</p>}
          {!settings.contactPhone && !settings.contactEmail && !settings.contactAddress && <p className="text-linen-300">Écrivez-nous via une demande de devis.</p>}
        </div>
        <div className="text-sm"><p className="mb-2 font-semibold text-linen-50">Explorer</p>
          <ul className="space-y-1"><li><Link to="/learn" className="hover:text-ochre-300">Atelier de formation</Link></li><li><Link to="/marketing" className="hover:text-ochre-300">Offres et actualités</Link></li><li><Link to="/shop" className="hover:text-ochre-300">Boutique</Link></li><li><Link to="/services" className="hover:text-ochre-300">Prestations</Link></li><li><Link to="/confidentialite" className="hover:text-ochre-300">Confidentialité</Link></li><li><Link to="/conditions" className="hover:text-ochre-300">Conditions d'utilisation</Link></li>
            {(user?.role === 'admin' || user?.role === 'trainer') && <li><Link to="/admin" className="text-ochre-300">Administration</Link></li>}</ul>
        </div>
      </div>
      <div className="border-t border-white/10 py-4 text-center text-xs text-linen-300">© {new Date().getFullYear()} {settings.appName} · Paiements en π via Pi Network</div>
    </footer>
  );
}

/** Garde : affiche un appel à la connexion tant que l'utilisateur n'est pas identifié. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, ready, login } = useApp();
  if (!ready) return <div className="grid place-items-center py-24 text-bark-500">Chargement…</div>;
  if (!user) return <LoginCard onLogin={login} />;
  return <>{children}</>;
}

export function LoginCard({ onLogin }: { onLogin: () => Promise<boolean> }) {
  const hasPi = inPiBrowser();
  return (
    <div className="container-x py-16">
      <div className="card mx-auto max-w-md p-8 text-center">
        <h1 className="font-display text-2xl">Connexion requise</h1>
        <p className="mt-2 text-sm text-bark-500">Connectez-vous avec votre compte Pi pour retrouver vos commandes, devis et inscriptions.</p>
        <button className="btn btn-primary mt-6 w-full" onClick={onLogin}>Se connecter avec Pi</button>
        {!hasPi && <p className="mt-4 rounded-xl bg-ochre-400/20 p-3 text-xs text-bark-700">La connexion Pi n'est disponible que dans le <b>Pi Browser</b>. Ouvrez cette application depuis Pi Browser.</p>}
      </div>
    </div>
  );
}

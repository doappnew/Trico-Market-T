import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../state/app';
import { inPiBrowser } from '../lib/pi';
import LangSwitch from '../components/LangSwitch';

/** Première page : présentation et connexion avec Pi (seul moyen de se connecter). */
export default function Welcome() {
  const { settings, login } = useApp();
  const [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); try { await login(); } finally { setBusy(false); } };
  return (
    <main className="relative isolate flex min-h-screen flex-col items-center justify-center overflow-hidden bg-indigo-900 px-6 py-10 text-center">
      <img src="/catalogue/boutique-pagnes.jpg" alt="" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-30" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-indigo-900/70 via-indigo-900/80 to-indigo-900" />
      <div className="absolute right-4 top-4"><LangSwitch light /></div>
      <img src="/logo-192.png" width={144} height={144} alt="" className="rounded-full shadow-2xl ring-4 ring-ochre-300/60" />
      <p className="mt-6 text-xs font-semibold uppercase tracking-[0.25em] text-ochre-300">Bienvenue</p>
      <h1 className="mt-2 font-display text-4xl font-semibold leading-tight !text-linen-50">{settings.appName}</h1>
      <p className="mt-3 max-w-xs text-lg text-linen-200">{settings.tagline || 'Tissage, tricotage et formations'}</p>
      <ul className="mt-6 flex flex-wrap justify-center gap-2 text-sm text-linen-100">
        {['Boutique', 'Prestations sur devis', 'Formations'].map((t) => <li key={t} className="rounded-full bg-white/10 px-3 py-1 ring-1 ring-white/20">{t}</li>)}
      </ul>
      <button onClick={go} disabled={busy} className="btn btn-primary mt-10 w-full max-w-xs py-4 text-lg">{busy ? 'Connexion…' : 'Se connecter avec Pi'}</button>
      {!inPiBrowser() && <p className="mt-4 max-w-xs rounded-xl bg-ochre-400/20 p-3 text-xs text-linen-100">La connexion n'est possible que dans le <b>Pi Browser</b>. Ouvrez cette application depuis Pi Browser.</p>}
      <p className="mt-8 text-xs text-linen-300">
        En vous connectant, vous acceptez nos <Link to="/conditions" className="underline">conditions d'utilisation</Link> et notre <Link to="/confidentialite" className="underline">politique de confidentialité</Link>.
      </p>
    </main>
  );
}

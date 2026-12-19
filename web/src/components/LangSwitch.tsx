import { getLang, setLang } from '../lib/i18n';

/** Bascule français / anglais (recharge la page). */
export default function LangSwitch({ light = false }: { light?: boolean }) {
  const cur = getLang();
  const base = light ? 'text-linen-100 ring-white/30' : 'text-indigo-800 ring-indigo-800/30';
  return (
    <div data-no-i18n className={`inline-flex overflow-hidden rounded-full text-xs font-semibold ring-1 ${base}`} role="group" aria-label="Langue / Language">
      {(['fr', 'en'] as const).map((l) => (
        <button key={l} type="button" onClick={() => cur !== l && setLang(l)} aria-pressed={cur === l}
          className={`px-2.5 py-1 uppercase ${cur === l ? (light ? 'bg-white/25' : 'bg-indigo-800 text-white') : ''}`}>{l}</button>
      ))}
    </div>
  );
}

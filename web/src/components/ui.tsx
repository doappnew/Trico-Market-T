import { ReactNode, useState } from 'react';
import { Link } from 'react-router-dom';
import TextileArt from './TextileArt';
import { TONE_CLASS, fmtPi } from '../lib/format';

export const Spinner = ({ label = 'Chargement…' }: { label?: string }) => (
  <div className="flex items-center justify-center gap-3 py-16 text-bark-500" role="status">
    <span className="h-5 w-5 animate-spin rounded-full border-2 border-ochre-400 border-t-transparent" /> {label}
  </div>
);

export const ErrorBox = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <div className="card p-6 text-center">
    <p className="text-madder-600">{message}</p>
    {onRetry && <button className="btn btn-ghost mt-4" onClick={onRetry}>Réessayer</button>}
  </div>
);

export const Empty = ({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) => (
  <div className="card p-8 text-center">
    <div className="mx-auto mb-4 h-14 w-14 overflow-hidden rounded-xl"><TextileArt seed={title} /></div>
    <p className="font-display text-lg text-indigo-800">{title}</p>
    {hint && <p className="mt-1 text-sm text-bark-500">{hint}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const Badge = ({ status, map }: { status: string; map: Record<string, [string, any]> }) => {
  const [label, tone] = map[status] || [status, 'neutral'];
  return <span className={`badge ${TONE_CLASS[tone as keyof typeof TONE_CLASS]}`}>{label}</span>;
};

/** Photo d'un produit / d'une formation ; motif tissé généré tant qu'aucune photo n'a été ajoutée. */
export function Img({ src, seed, className = '' }: { src?: string | null; seed: string; className?: string }) {
  const [bad, setBad] = useState(false);
  return (
    <div className={`relative overflow-hidden bg-linen-200 ${className}`}>
      {src && !bad ? <img src={src} alt="" loading="lazy" onError={() => setBad(true)} className="h-full w-full object-cover" /> : <TextileArt seed={seed} />}
    </div>
  );
}

export const Price = ({ value, className = '' }: { value: number; className?: string }) => (
  <span className={`font-display font-semibold text-indigo-800 ${className}`}>{value === 0 ? 'Gratuit' : fmtPi(value)}</span>
);

export const Section = ({ eyebrow, title, action, children }: { eyebrow?: string; title: string; action?: ReactNode; children: ReactNode }) => (
  <section className="container-x py-10 sm:py-14">
    <div className="mb-6 flex items-end justify-between gap-4">
      <div>{eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}<h2 className="section-title">{title}</h2></div>
      {action}
    </div>
    {children}
  </section>
);

export const PageHead = ({ title, back, children }: { title: string; back?: { to: string; label: string }; children?: ReactNode }) => (
  <div className="container-x pt-6 pb-2">
    {back && <Link to={back.to} className="mb-2 inline-block text-sm text-bark-500 hover:text-madder-500">← {back.label}</Link>}
    <div className="flex items-center justify-between gap-3"><h1 className="font-display text-2xl sm:text-4xl font-semibold">{title}</h1>{children}</div>
  </div>
);

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (<div><label className="label">{label}</label>{children}{hint && <p className="mt-1 text-xs text-bark-500">{hint}</p>}</div>);
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-indigo-900/60 p-0 sm:p-4" onClick={onClose}>
      <div className="card w-full max-w-md rounded-b-none sm:rounded-b-2xl p-5 safe-bottom" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between"><h3 className="font-display text-xl">{title}</h3><button onClick={onClose} className="text-2xl leading-none text-bark-500" aria-label="Fermer">×</button></div>
        {children}
      </div>
    </div>
  );
}

export const Tabs = ({ tabs, value, onChange }: { tabs: [string, string][]; value: string; onChange: (v: string) => void }) => (
  <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0"><div className="flex gap-2 pb-1">
    {tabs.map(([k, l]) => (
      <button key={k} onClick={() => onChange(k)} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${value === k ? 'bg-indigo-800 text-linen-50' : 'bg-white text-bark-700 border border-linen-300'}`}>{l}</button>
    ))}
  </div></div>
);

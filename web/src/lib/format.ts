import { locale } from './i18n';
export const fmtPi = (n: number | string | null | undefined) => {
  if (n === null || n === undefined || n === '') return '—';
  const v = Number(n);
  return `${v.toLocaleString(locale(), { maximumFractionDigits: 7 })} π`;
};
export const fmtDate = (d: string) => new Date(String(d).length === 10 ? d + 'T12:00:00' : d).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
export const fmtDateTime = (d: string) => new Date(d).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export const DEPARTMENTS = ['Alibori', 'Atacora', 'Atlantique', 'Borgou', 'Collines', 'Couffo', 'Donga', 'Littoral', 'Mono', 'Ouémé', 'Plateau', 'Zou'];

export const LEVELS: Record<string, string> = { beginner: 'Débutant', intermediate: 'Intermédiaire', advanced: 'Avancé' };

type Tone = 'neutral' | 'info' | 'warn' | 'ok' | 'bad';
export const QUOTE_STATUS: Record<string, [string, Tone]> = {
  pending_fee: ['Frais à régler', 'warn'], new: ['Nouvelle demande', 'info'], under_review: ['En cours d\'étude', 'info'], quote_sent: ['Devis envoyé', 'warn'],
  quote_accepted: ['Devis accepté', 'ok'], quote_refused: ['Devis refusé', 'bad'], order_confirmed: ['Commande confirmée', 'ok'],
  in_production: ['En production', 'info'], completed: ['Terminée', 'ok'], delivered: ['Livrée ou retirée', 'ok'], cancelled: ['Annulée', 'bad'],
};
export const ORDER_STATUS: Record<string, [string, Tone]> = {
  pending_payment: ['En attente de paiement', 'warn'], confirmed: ['Confirmée', 'ok'], in_production: ['En fabrication', 'info'],
  ready: ['Prête', 'ok'], shipped: ['En livraison', 'info'], completed: ['Terminée / livrée', 'ok'], cancelled: ['Annulée', 'bad'],
};
export const ENROLL_STATUS: Record<string, [string, Tone]> = {
  pending_payment: ['Paiement à effectuer', 'warn'], pending: ['En attente de confirmation', 'warn'], confirmed: ['Confirmée', 'ok'],
  rejected: ['Refusée', 'bad'], cancelled: ['Annulée', 'bad'],
};
export const PAY_STATUS: Record<string, [string, Tone]> = {
  created: ['Initié', 'neutral'], approved: ['En cours', 'warn'], completed: ['Confirmé', 'ok'], cancelled: ['Annulé', 'bad'], failed: ['Échoué', 'bad'],
};
export const TONE_CLASS: Record<Tone, string> = {
  neutral: 'bg-linen-200 text-bark-700', info: 'bg-indigo-800/10 text-indigo-800', warn: 'bg-ochre-400/25 text-ochre-500',
  ok: 'bg-moss-500/15 text-moss-600', bad: 'bg-madder-500/15 text-madder-600',
};

const toCamel = (s) => s.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
export const toSnake = (s) => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

/** Convertit les clés snake_case (premier niveau, et listes d'objets) en camelCase. */
export function camel(v) {
  if (Array.isArray(v)) return v.map(camel);
  if (v && typeof v === 'object' && !(v instanceof Date) && !Buffer.isBuffer(v)) {
    return Object.fromEntries(Object.entries(v).map(([k, val]) => [toCamel(k), val]));
  }
  return v;
}

/** Arrondi à 7 décimales (précision de Pi). */
export const r7 = (n) => Math.round(Number(n) * 1e7) / 1e7;
export const sameAmount = (a, b) => Math.abs(Number(a) - Number(b)) < 1e-6;

export const DEPARTMENTS = ['Alibori', 'Atacora', 'Atlantique', 'Borgou', 'Collines', 'Couffo', 'Donga', 'Littoral', 'Mono', 'Ouémé', 'Plateau', 'Zou'];

export const DEFAULT_SETTINGS = {
  appName: 'MÉTIERS-COMMERCE ET FOURNITURES DE PAGNES TISSÉS-TRICOTÉS/ B-B',
  tagline: 'Le textile, notre passion !',
  about: 'Un atelier numérique où l\'on apprend, où l\'on crée et où l\'on commande des pièces textiles faites à la main.',
  contactEmail: '',
  contactPhone: '',
  contactAddress: '',
  facebookUrl: '',
  whatsapp: '',
  quoteFeePi: '1', // frais (en π) facturés à chaque demande de devis ; 0 = gratuit
};

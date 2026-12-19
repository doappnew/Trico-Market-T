import { EN, EN_PATTERNS } from './en';

export type Lang = 'fr' | 'en';
const KEY = 'tm_lang';
export const getLang = (): Lang => { try { return localStorage.getItem(KEY) === 'en' ? 'en' : 'fr'; } catch { return 'fr'; } };
/** Change la langue puis recharge la page (dates, nombres et textes sont ainsi tous cohérents). */
export const setLang = (l: Lang) => { try { localStorage.setItem(KEY, l); } catch { /* stockage indisponible */ } window.location.reload(); };
export const locale = () => (getLang() === 'en' ? 'en-GB' : 'fr-FR');

const norm = (s: string) => s.replace(/’/g, "'").replace(/\s+/g, ' ').trim();
const NEWLINE_KEYS: Record<string, string> = {};
Object.keys(EN).forEach((k) => { NEWLINE_KEYS[norm(k)] = EN[k]; });

/** Traduit un texte français entier (ou renvoie null s'il est inconnu). */
export function translate(s: string): string | null {
  const key = norm(s);
  if (!key) return null;
  const hit = NEWLINE_KEYS[key];
  if (hit !== undefined) return hit;
  for (const [re, fn] of EN_PATTERNS) { const m = key.match(re); if (m) return fn(m, (x) => translate(x) ?? x); }
  return null;
}

const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
const done = new WeakMap<Node, string>(); // texte déjà produit par nous (pour ignorer nos propres modifications)

function fixText(n: Text) {
  const d = n.data;
  if (done.get(n) === d) return;
  const t = translate(d);
  if (t === null) return;
  const lead = d.match(/^\s*/)![0], trail = d.match(/\s*$/)![0];
  const out = lead + t + trail;
  done.set(n, out);
  n.data = out;
}
function fixAttrs(e: Element) {
  for (const a of ATTRS) {
    const v = e.getAttribute(a);
    if (!v) continue;
    const t = translate(v);
    if (t !== null && t !== v) e.setAttribute(a, t);
  }
}
function skip(n: Node): boolean {
  const el = n.nodeType === 1 ? (n as Element) : n.parentElement;
  return !el || !!el.closest('[data-no-i18n], script, style, textarea, code');
}
function walk(root: Node) {
  if (skip(root)) return;
  if (root.nodeType === 3) { fixText(root as Text); return; }
  if (root.nodeType !== 1) return;
  fixAttrs(root as Element);
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n: Node | null = tw.nextNode();
  while (n) {
    if (n.nodeType === 3) { if (!skip(n)) fixText(n as Text); } else if (!skip(n)) fixAttrs(n as Element);
    n = tw.nextNode();
  }
}

/** Active la traduction anglaise de l'interface client (sans effet en français). */
export function startTranslator() {
  document.documentElement.lang = getLang();
  if (getLang() !== 'en') return;
  walk(document.body);
  new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === 'childList') m.addedNodes.forEach((n) => walk(n));
      else if (m.type === 'characterData') { if (!skip(m.target)) fixText(m.target as Text); }
      else if (m.type === 'attributes') { if (!skip(m.target)) fixAttrs(m.target as Element); }
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export const bad = (m, code) => new HttpError(400, m, code);
export const forbidden = (m = 'Accès refusé') => new HttpError(403, m);
export const notFound = (m = 'Introuvable') => new HttpError(404, m);
export const conflict = (m, code) => new HttpError(409, m, code);

export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Valide req.body / req.query avec un schéma zod ; remplace par la valeur nettoyée. */
export const body = (schema) => (req, _res, next) => {
  const r = schema.safeParse(req.body ?? {});
  if (!r.success) return next(zodToHttp(r.error));
  req.body = r.data;
  next();
};

function zodToHttp(err) {
  const first = err.issues[0];
  const path = first.path.join('.');
  return new HttpError(400, `Champ invalide${path ? ` « ${path} »` : ''} : ${first.message}`, 'validation');
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) err = zodToHttp(err);
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, code: err.code });
  if (err?.code === '23505') return res.status(409).json({ error: 'Cet élément existe déjà.', code: 'duplicate' });
  if (err?.code === '23503') return res.status(409).json({ error: 'Cet élément est utilisé ailleurs : désactivez-le plutôt que de le supprimer.', code: 'in_use' });
  if (err?.code === '23514' || err?.code === '22P02') return res.status(400).json({ error: 'Valeur invalide.', code: 'invalid' });
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'Requête trop volumineuse.' });
  if (err?.name === 'MulterError') return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Fichier trop volumineux.' : 'Téléversement invalide.' });
  console.error('[error]', req.method, req.path, err?.message);
  res.status(500).json({ error: 'Erreur interne du serveur.' });
}

export const slugify = (s) =>
  String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'item';

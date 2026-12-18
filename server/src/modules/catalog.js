import { Router } from 'express';
import { q } from '../db/pool.js';
import { wrap, notFound } from '../lib/http.js';
import { camel } from '../lib/util.js';
import { requireAuth } from '../lib/auth.js';

export const catalogRouter = Router();

const SEATS_LEFT = `GREATEST(c.seats - (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status IN ('pending_payment','pending','confirmed')), 0)`;
const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const byIdOrSlug = (v) => (uuidRe.test(v) ? ['id', v] : ['slug', v]);

catalogRouter.get('/categories', wrap(async (req, res) => {
  const { rows } = await q('SELECT * FROM categories WHERE ($1::text IS NULL OR type = $1) ORDER BY sort_order, name', [req.query.type || null]);
  res.json(camel(rows));
}));

// ---- Formations
const courseSelect = `SELECT c.*, cat.name AS category_name, cat.slug AS category_slug, ${SEATS_LEFT} AS seats_left
  FROM courses c LEFT JOIN categories cat ON cat.id = c.category_id`;

catalogRouter.get('/courses', wrap(async (req, res) => {
  const { category, level, q: term } = req.query;
  const { rows } = await q(
    `${courseSelect} WHERE c.published
       AND ($1::text IS NULL OR cat.slug = $1)
       AND ($2::text IS NULL OR c.level = $2)
       AND ($3::text IS NULL OR c.title ILIKE '%' || $3 || '%' OR c.description ILIKE '%' || $3 || '%')
     ORDER BY c.created_at DESC`,
    [category || null, level || null, term || null],
  );
  res.json(camel(rows));
}));

catalogRouter.get('/courses/:ref', wrap(async (req, res) => {
  const [col, val] = byIdOrSlug(req.params.ref);
  const { rows } = await q(`${courseSelect} WHERE c.published AND c.${col} = $1`, [val]);
  if (!rows[0]) throw notFound('Formation introuvable');
  res.json(camel(rows[0]));
}));

// ---- Boutique
const productSelect = `SELECT p.*, cat.name AS category_name, cat.slug AS category_slug
  FROM products p LEFT JOIN categories cat ON cat.id = p.category_id`;

catalogRouter.get('/products', wrap(async (req, res) => {
  const { category, availability, q: term, sort } = req.query;
  const order = { price_asc: 'p.price_pi ASC', price_desc: 'p.price_pi DESC', name: 'p.name ASC' }[sort] || 'p.created_at DESC';
  const { rows } = await q(
    `${productSelect} WHERE p.published
       AND ($1::text IS NULL OR cat.slug = $1)
       AND ($2::text IS NULL OR p.availability = $2)
       AND ($3::text IS NULL OR p.name ILIKE '%' || $3 || '%' OR p.description ILIKE '%' || $3 || '%')
     ORDER BY ${order}`,
    [category || null, availability || null, term || null],
  );
  res.json(camel(rows));
}));

catalogRouter.get('/products/:ref', wrap(async (req, res) => {
  const [col, val] = byIdOrSlug(req.params.ref);
  const { rows } = await q(`${productSelect} WHERE p.published AND p.${col} = $1`, [val]);
  if (!rows[0]) throw notFound('Produit introuvable');
  res.json(camel(rows[0]));
}));

// ---- Prestations
catalogRouter.get('/services', wrap(async (_req, res) => {
  const { rows } = await q('SELECT * FROM services WHERE published ORDER BY sort_order, created_at');
  res.json(camel(rows));
}));
catalogRouter.get('/services/:ref', wrap(async (req, res) => {
  const [col, val] = byIdOrSlug(req.params.ref);
  const { rows } = await q(`SELECT * FROM services WHERE published AND ${col} = $1`, [val]);
  if (!rows[0]) throw notFound('Prestation introuvable');
  res.json(camel(rows[0]));
}));

catalogRouter.get('/promotions', wrap(async (_req, res) => {
  const { rows } = await q(`SELECT id, title, subtitle, kind, images, link, cta_label FROM promotions WHERE published AND (ends_at IS NULL OR ends_at > now()) ORDER BY sort_order, created_at DESC`);
  res.json(camel(rows));
}));

catalogRouter.get('/testimonials', wrap(async (_req, res) => {
  const { rows } = await q('SELECT id, author, text, rating FROM testimonials WHERE published ORDER BY created_at DESC LIMIT 12');
  res.json(camel(rows));
}));

// ---- Favoris
export const favoritesRouter = Router();
favoritesRouter.use(requireAuth);
favoritesRouter.get('/', wrap(async (req, res) => {
  const { rows } = await q(
    `${productSelect} JOIN favorites f ON f.product_id = p.id WHERE f.user_id = $1 AND p.published ORDER BY f.created_at DESC`,
    [req.user.id],
  );
  res.json(camel(rows));
}));
favoritesRouter.put('/:productId', wrap(async (req, res) => {
  if (!uuidRe.test(req.params.productId)) throw notFound();
  const r = await q('SELECT 1 FROM products WHERE id = $1 AND published', [req.params.productId]);
  if (!r.rowCount) throw notFound('Produit introuvable');
  await q('INSERT INTO favorites (user_id, product_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, req.params.productId]);
  res.json({ ok: true });
}));
favoritesRouter.delete('/:productId', wrap(async (req, res) => {
  if (!uuidRe.test(req.params.productId)) throw notFound();
  await q('DELETE FROM favorites WHERE user_id = $1 AND product_id = $2', [req.user.id, req.params.productId]);
  res.json({ ok: true });
}));

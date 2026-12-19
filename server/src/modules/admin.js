import { Router } from 'express';
import { z } from 'zod';
import { q, tx } from '../db/pool.js';
import { body, wrap, bad, conflict, notFound, forbidden, slugify } from '../lib/http.js';
import { requireAdmin, requireStaff } from '../lib/auth.js';
import { camel, toSnake } from '../lib/util.js';
import { audit, notify } from '../lib/notify.js';
import { getSettings } from './settings.js';
import { releaseStock } from './orders.js';
import { DEFAULT_SETTINGS } from '../lib/util.js';

export const adminRouter = Router();

const img = z.string().max(500).regex(/^(\/api\/files\/[0-9a-f-]{36}|\/catalogue\/[a-z0-9-]+\.(jpg|png|webp)|https:\/\/[^\s]+)$/, 'image invalide');
const images = z.array(img).max(10);
const uuidOrNull = z.string().uuid().nullable();

// ------------------------------------------------------------------ CRUD générique
const JSON_COLS = new Set(['images', 'materials']);

function crud(router, path, { table, schema, listSql, slugFrom, hooks = {}, touch = false, guard }) {
  const mw = guard || requireAdmin;
  const entity = table;

  router.get(path, mw, wrap(async (req, res) => {
    const where = hooks.scope ? hooks.scope(req) : { sql: 'TRUE', params: [] };
    const { rows } = await q(`${listSql || `SELECT t.* FROM ${table} t`} WHERE ${where.sql} ORDER BY t.${hooks.orderBy || 'created_at DESC'}`, where.params);
    res.json(camel(rows));
  }));

  router.post(path, mw, body(schema), wrap(async (req, res) => {
    const data = { ...req.body };
    if (hooks.beforeCreate) await hooks.beforeCreate(req, data);
    if (slugFrom) {
      const base = slugify(data[slugFrom]);
      let slug = base;
      for (let i = 2; (await q(`SELECT 1 FROM ${table} WHERE slug = $1${table === 'categories' ? ' AND type = $2' : ''}`, table === 'categories' ? [slug, data.type] : [slug])).rowCount; i++) slug = `${base}-${i}`;
      data.slug = slug;
    }
    const keys = Object.keys(data);
    const vals = keys.map((k) => (JSON_COLS.has(k) ? JSON.stringify(data[k]) : data[k]));
    const { rows: [row] } = await q(
      `INSERT INTO ${table} (${keys.map(toSnake).join(',')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(',')}) RETURNING *`, vals);
    await audit(req, 'create', entity, row.id);
    res.status(201).json(camel(row));
  }));

  router.patch(`${path}/:id`, mw, body(schema.partial()), wrap(async (req, res) => {
    const data = { ...req.body };
    if (hooks.beforeUpdate) await hooks.beforeUpdate(req, data);
    const keys = Object.keys(data);
    if (!keys.length) throw bad('Aucune modification.');
    const vals = keys.map((k) => (JSON_COLS.has(k) ? JSON.stringify(data[k]) : data[k]));
    const own = hooks.ownership ? hooks.ownership(req, keys.length + 2) : { sql: '', params: [] };
    const { rows: [row] } = await q(
      `UPDATE ${table} SET ${keys.map((k, i) => `${toSnake(k)} = $${i + 2}`).join(', ')}${touch ? ', updated_at = now()' : ''}
        WHERE id = $1 ${own.sql} RETURNING *`, [req.params.id, ...vals, ...own.params]);
    if (!row) throw notFound();
    await audit(req, 'update', entity, row.id, { fields: keys });
    res.json(camel(row));
  }));

  router.delete(`${path}/:id`, mw, wrap(async (req, res) => {
    const own = hooks.ownership ? hooks.ownership(req, 2) : { sql: '', params: [] };
    const r = await q(`DELETE FROM ${table} WHERE id = $1 ${own.sql}`, [req.params.id, ...own.params]);
    if (!r.rowCount) throw notFound();
    await audit(req, 'delete', entity, req.params.id);
    res.json({ ok: true });
  }));
}

const courseSchema = z.object({
  title: z.string().trim().min(3).max(150),
  categoryId: uuidOrNull.optional(),
  description: z.string().max(6000).default(''),
  program: z.string().max(6000).default(''),
  level: z.enum(['beginner', 'intermediate', 'advanced']).default('beginner'),
  duration: z.string().max(100).default(''),
  pricePi: z.number().min(0).max(1e9).default(0),
  location: z.string().max(200).default(''),
  trainerId: uuidOrNull.optional(),
  trainerName: z.string().max(120).default(''),
  seats: z.number().int().min(0).max(10000).default(10),
  conditions: z.string().max(3000).default(''),
  images,
  videoUrl: z.string().url().max(500).nullable().optional(),
  materials: z.array(z.object({ title: z.string().max(120), url: z.string().max(500) })).max(20).default([]),
  published: z.boolean().default(false),
});

// Un formateur ne gère que ses propres formations.
const trainerScope = {
  scope: (req) => (req.user.role === 'trainer' ? { sql: 't.trainer_id = $1', params: [req.user.id] } : { sql: 'TRUE', params: [] }),
  ownership: (req, n) => (req.user.role === 'trainer' ? { sql: `AND trainer_id = $${n}`, params: [req.user.id] } : { sql: '', params: [] }),
  beforeCreate: (req, data) => {
    if (req.user.role === 'trainer') { data.trainerId = req.user.id; data.trainerName = req.user.display_name || req.user.username; }
  },
  beforeUpdate: (req, data) => { if (req.user.role === 'trainer') { delete data.trainerId; delete data.trainerName; } },
};
crud(adminRouter, '/courses', {
  table: 'courses', schema: courseSchema, slugFrom: 'title', touch: true, guard: requireStaff, hooks: trainerScope,
  listSql: `SELECT t.*, cat.name AS category_name,
     (SELECT COUNT(*)::int FROM enrollments e WHERE e.course_id = t.id AND e.status IN ('pending_payment','pending','confirmed')) AS enrolled
     FROM courses t LEFT JOIN categories cat ON cat.id = t.category_id`,
});

crud(adminRouter, '/products', {
  table: 'products', slugFrom: 'name', touch: true,
  schema: z.object({
    name: z.string().trim().min(2).max(150),
    categoryId: uuidOrNull.optional(),
    description: z.string().max(6000).default(''),
    characteristics: z.string().max(3000).default(''),
    pricePi: z.number().positive().max(1e9),
    availability: z.enum(['in_stock', 'made_to_order']).default('in_stock'),
    stockQty: z.number().int().min(0).max(1e6).default(0),
    leadTimeDays: z.number().int().min(1).max(365).nullable().optional(),
    images,
    sellerName: z.string().max(120).default(''),
    published: z.boolean().default(false),
  }),
  listSql: 'SELECT t.*, cat.name AS category_name FROM products t LEFT JOIN categories cat ON cat.id = t.category_id',
});

crud(adminRouter, '/categories', {
  table: 'categories', slugFrom: 'name',
  schema: z.object({ type: z.enum(['product', 'course']), name: z.string().trim().min(2).max(80), sortOrder: z.number().int().default(0) }),
  hooks: { orderBy: 'sort_order, name' },
});
crud(adminRouter, '/services', {
  table: 'services', slugFrom: 'title',
  schema: z.object({ title: z.string().trim().min(3).max(150), description: z.string().max(6000).default(''), images, published: z.boolean().default(false), sortOrder: z.number().int().default(0) }),
});
crud(adminRouter, '/promotions', {
  table: 'promotions',
  schema: z.object({
    title: z.string().trim().min(2).max(120), subtitle: z.string().max(300).default(''),
    kind: z.enum(['carousel', 'promo', 'news']).default('promo'), images,
    link: z.string().max(300).regex(/^(\/[^\s]*|https:\/\/[^\s]+)$/, 'lien interne (/boutique…) ou https://…').nullable().optional(),
    ctaLabel: z.string().max(40).default(''), sortOrder: z.number().int().default(0),
    endsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(), published: z.boolean().default(false),
  }),
});
crud(adminRouter, '/testimonials', {
  table: 'testimonials',
  schema: z.object({ author: z.string().trim().min(2).max(80), text: z.string().trim().min(5).max(1000), rating: z.number().int().min(1).max(5).default(5), published: z.boolean().default(true) }),
});

// ------------------------------------------------------------------ Tableau de bord
adminRouter.get('/stats', requireAdmin, wrap(async (_req, res) => {
  const [{ rows: [s] }, { rows: series }] = await Promise.all([
    q(`SELECT
      (SELECT COUNT(*)::int FROM users WHERE role = 'client') AS customers,
      (SELECT COUNT(DISTINCT user_id)::int FROM enrollments WHERE status = 'confirmed') AS learners,
      (SELECT COUNT(*)::int FROM courses WHERE published) AS active_courses,
      (SELECT COUNT(*)::int FROM products WHERE published) AS published_products,
      (SELECT COUNT(*)::int FROM orders WHERE status <> 'pending_payment' AND status <> 'cancelled') AS orders,
      (SELECT COUNT(*)::int FROM quotes WHERE status IN ('new','under_review')) AS pending_quotes,
      (SELECT COUNT(*)::int FROM quotes WHERE status IN ('quote_accepted','order_confirmed','in_production','completed','delivered')) AS accepted_quotes,
      (SELECT COALESCE(SUM(amount_pi),0) FROM payments WHERE status = 'completed') AS revenue_pi,
      (SELECT COUNT(*)::int FROM payments WHERE status = 'completed') AS confirmed_payments,
      (SELECT COUNT(*)::int FROM enrollments WHERE status = 'pending') AS pending_enrollments,
      (SELECT COUNT(*)::int FROM orders WHERE status IN ('confirmed','in_production','ready','shipped')) AS orders_to_process`),
    q(`SELECT to_char(d::date, 'YYYY-MM-DD') AS day,
        COALESCE((SELECT SUM(amount_pi) FROM payments WHERE status = 'completed' AND completed_at::date = d::date), 0) AS total
       FROM generate_series(now() - interval '13 days', now(), interval '1 day') d ORDER BY d`),
  ]);
  const [{ rows: recentOrders }, { rows: recentQuotes }] = await Promise.all([
    q(`SELECT o.id, o.number, o.status, o.total_pi, o.kind, o.created_at, COALESCE(u.display_name, u.username) AS user_name FROM orders o JOIN users u ON u.id = o.user_id WHERE o.status <> 'cancelled' ORDER BY o.created_at DESC LIMIT 5`),
    q(`SELECT qt.id, qt.service_title, qt.status, qt.created_at, COALESCE(u.display_name, u.username) AS user_name FROM quotes qt JOIN users u ON u.id = qt.user_id WHERE qt.status <> 'pending_fee' ORDER BY qt.created_at DESC LIMIT 5`),
  ]);
  res.json({ ...camel(s), series, recentOrders: camel(recentOrders), recentQuotes: camel(recentQuotes) });
}));

// ------------------------------------------------------------------ Utilisateurs
adminRouter.get('/users', requireAdmin, wrap(async (req, res) => {
  const { rows } = await q(
    `SELECT id, username, display_name, email, phone, city, role, active, created_at, last_login FROM users
      WHERE ($1::text IS NULL OR username ILIKE '%' || $1 || '%' OR display_name ILIKE '%' || $1 || '%')
      ORDER BY created_at DESC LIMIT 300`, [req.query.q || null]);
  res.json(camel(rows));
}));
adminRouter.patch('/users/:id', requireAdmin, body(z.object({ role: z.enum(['client', 'trainer', 'admin']).optional(), active: z.boolean().optional() })), wrap(async (req, res) => {
  if (req.params.id === req.user.id) throw forbidden('Vous ne pouvez pas modifier votre propre rôle ou statut.');
  const { rows: [u] } = await q(
    'UPDATE users SET role = COALESCE($2, role), active = COALESCE($3, active) WHERE id = $1 RETURNING id, username, role, active',
    [req.params.id, req.body.role ?? null, req.body.active ?? null]);
  if (!u) throw notFound();
  await audit(req, 'update', 'users', u.id, req.body);
  res.json(camel(u));
}));

// ------------------------------------------------------------------ Inscriptions
adminRouter.get('/enrollments', requireStaff, wrap(async (req, res) => {
  const { rows } = await q(
    `SELECT e.*, c.title AS course_title, COALESCE(u.display_name, u.username) AS user_name, u.username, u.email, u.phone AS user_phone
       FROM enrollments e JOIN courses c ON c.id = e.course_id JOIN users u ON u.id = e.user_id
      WHERE ($1::text <> 'trainer' OR c.trainer_id = $2) AND ($3::text IS NULL OR e.status = $3)
      ORDER BY e.created_at DESC LIMIT 500`, [req.user.role, req.user.id, req.query.status || null]);
  res.json(camel(rows));
}));
adminRouter.patch('/enrollments/:id', requireStaff, body(z.object({ status: z.enum(['confirmed', 'rejected', 'cancelled']) })), wrap(async (req, res) => {
  const out = await tx(async (c) => {
    const { rows: [e] } = await c.query(
      `SELECT e.*, c.title, c.trainer_id FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.id = $1 FOR UPDATE OF e`, [req.params.id]);
    if (!e || (req.user.role === 'trainer' && e.trainer_id !== req.user.id)) throw notFound();
    const next = req.body.status;
    const ok = (e.status === 'pending' && ['confirmed', 'rejected'].includes(next)) ||
      (['pending_payment', 'confirmed'].includes(e.status) && next === 'cancelled');
    if (!ok) throw conflict(`Passage « ${e.status} » → « ${next} » impossible.`);
    if (e.status === 'pending_payment') {
      const open = await c.query(`SELECT 1 FROM payments WHERE enrollment_id = $1 AND status = 'approved'`, [e.id]);
      if (open.rowCount) throw conflict('Un paiement est en cours pour cette inscription.');
      await c.query(`UPDATE payments SET status = 'cancelled' WHERE enrollment_id = $1 AND status = 'created'`, [e.id]);
    }
    await c.query('UPDATE enrollments SET status = $2, updated_at = now() WHERE id = $1', [e.id, next]);
    const paid = await c.query(`SELECT COALESCE(SUM(amount_pi),0) AS s FROM payments WHERE enrollment_id = $1 AND status = 'completed'`, [e.id]);
    const label = { confirmed: 'confirmée', rejected: 'refusée', cancelled: 'annulée' }[next];
    await notify(c, e.user_id, 'enrollment_' + next, `Inscription ${label}`, e.title, '/activities');
    return { refundDue: next !== 'confirmed' && Number(paid.rows[0].s) > 0 };
  });
  await audit(req, 'enrollment_status', 'enrollments', req.params.id, req.body);
  res.json(out);
}));

// ------------------------------------------------------------------ Devis
adminRouter.get('/quotes', requireAdmin, wrap(async (req, res) => {
  const { rows } = await q(
    `SELECT qt.id, qt.service_title, qt.status, qt.quantity, qt.price_pi, qt.revision_requested, qt.created_at, qt.updated_at,
            COALESCE(u.display_name, u.username) AS user_name
       FROM quotes qt JOIN users u ON u.id = qt.user_id WHERE qt.status <> 'pending_fee' AND ($1::text IS NULL OR qt.status = $1) ORDER BY qt.updated_at DESC LIMIT 500`,
    [req.query.status || null]);
  res.json(camel(rows));
}));
adminRouter.get('/quotes/:id', requireAdmin, wrap(async (req, res) => {
  const { rows: [qt0] } = await q('SELECT status, user_id, service_title FROM quotes WHERE id = $1', [req.params.id]);
  if (!qt0 || qt0.status === 'pending_fee') throw notFound();
  if (qt0.status === 'new') {
    await q(`UPDATE quotes SET status = 'under_review', updated_at = now() WHERE id = $1 AND status = 'new'`, [req.params.id]);
    await notify(null, qt0.user_id, 'quote_review', 'Demande en cours d\'étude', qt0.service_title, `/quotes/${req.params.id}`);
  }
  const { loadQuote } = await import('./quotes.js');
  res.json(await loadQuote(req.params.id, req.user));
}));
adminRouter.put('/quotes/:id/proposal', requireAdmin, body(z.object({
  pricePi: z.number().positive().max(1e9),
  leadTimeDays: z.number().int().min(1).max(730),
  conditions: z.string().trim().max(3000).default(''),
  depositPercent: z.number().int().min(1).max(100).default(100),
})), wrap(async (req, res) => {
  const b = req.body;
  const { rows: [qt] } = await q(
    `UPDATE quotes SET price_pi = $2, lead_time_days = $3, conditions = $4, deposit_percent = $5, status = 'quote_sent', revision_requested = false, updated_at = now()
      WHERE id = $1 AND status IN ('new','under_review','quote_sent') RETURNING user_id, service_title`,
    [req.params.id, b.pricePi, b.leadTimeDays, b.conditions, b.depositPercent]);
  if (!qt) throw conflict('Ce devis ne peut plus être modifié (déjà accepté, refusé ou clôturé).');
  await notify(null, qt.user_id, 'quote_sent', 'Votre devis est prêt', `${qt.service_title} : ${b.pricePi} π, délai ${b.leadTimeDays} jours.`, `/quotes/${req.params.id}`);
  await audit(req, 'quote_proposal', 'quotes', req.params.id, { pricePi: b.pricePi });
  const { loadQuote } = await import('./quotes.js');
  res.json(await loadQuote(req.params.id, req.user));
}));
adminRouter.post('/quotes/:id/close', requireAdmin, wrap(async (req, res) => {
  const { rows: [qt] } = await q(
    `UPDATE quotes SET status = 'cancelled', updated_at = now() WHERE id = $1 AND status IN ('new','under_review','quote_sent') RETURNING user_id, service_title`, [req.params.id]);
  if (!qt) throw conflict('Cette demande ne peut plus être clôturée.');
  await notify(null, qt.user_id, 'quote_closed', 'Demande clôturée', qt.service_title, `/quotes/${req.params.id}`);
  await audit(req, 'quote_close', 'quotes', req.params.id);
  res.json({ ok: true });
}));

// ------------------------------------------------------------------ Commandes
adminRouter.get('/orders', requireAdmin, wrap(async (req, res) => {
  const { rows } = await q(
    `SELECT o.*, COALESCE(u.display_name, u.username) AS user_name, qt.service_title,
        (SELECT string_agg(name || ' ×' || qty, ', ') FROM order_items WHERE order_id = o.id) AS summary
       FROM orders o JOIN users u ON u.id = o.user_id LEFT JOIN quotes qt ON qt.id = o.quote_id
      WHERE ($1::text IS NULL OR o.status = $1) ORDER BY o.created_at DESC LIMIT 500`, [req.query.status || null]);
  res.json(camel(rows));
}));

const FLOW = ['confirmed', 'in_production', 'ready', 'shipped', 'completed'];
const QUOTE_MIRROR = { confirmed: 'order_confirmed', in_production: 'in_production', ready: 'completed', completed: 'delivered' };
const ORDER_NOTICE = {
  in_production: ['Préparation / fabrication commencée', 'production_started'], ready: ['Commande prête', 'order_ready'],
  shipped: ['Votre commande est en cours de livraison', 'order_shipped'], completed: ['Commande terminée / livrée', 'order_completed'],
};

adminRouter.patch('/orders/:id/status', requireAdmin, body(z.object({ status: z.enum(['in_production', 'ready', 'shipped', 'completed', 'cancelled']) })), wrap(async (req, res) => {
  const out = await tx(async (c) => {
    const { rows: [o] } = await c.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!o) throw notFound();
    const next = req.body.status;
    if (next === 'cancelled') {
      if (!['pending_payment', 'confirmed', 'in_production'].includes(o.status)) throw conflict('Cette commande ne peut plus être annulée.');
      const open = await c.query(`SELECT 1 FROM payments WHERE order_id = $1 AND status = 'approved'`, [o.id]);
      if (open.rowCount) throw conflict('Un paiement est en cours sur cette commande.');
      await c.query(`UPDATE payments SET status = 'cancelled' WHERE order_id = $1 AND status = 'created'`, [o.id]);
      await releaseStock(c, o.id);
      await c.query(`UPDATE orders SET status = 'cancelled', updated_at = now() WHERE id = $1`, [o.id]);
      if (o.quote_id) await c.query(`UPDATE quotes SET status = 'cancelled', updated_at = now() WHERE id = $1`, [o.quote_id]);
      await notify(c, o.user_id, 'order_cancelled', 'Commande annulée', `Commande n°${o.number}`, o.quote_id ? `/quotes/${o.quote_id}` : `/orders/${o.id}`);
      return { refundDue: Number(o.paid_pi) > 0 };
    }
    if (FLOW.indexOf(next) <= FLOW.indexOf(o.status) || FLOW.indexOf(o.status) < 0) throw conflict(`Passage « ${o.status} » → « ${next} » impossible.`);
    await c.query('UPDATE orders SET status = $2, updated_at = now() WHERE id = $1', [o.id, next]);
    if (o.quote_id && QUOTE_MIRROR[next]) await c.query('UPDATE quotes SET status = $2, updated_at = now() WHERE id = $1', [o.quote_id, QUOTE_MIRROR[next]]);
    const [title, type] = ORDER_NOTICE[next];
    await notify(c, o.user_id, type, title, `Commande n°${o.number}`, o.quote_id ? `/quotes/${o.quote_id}` : `/orders/${o.id}`);
    return { refundDue: false };
  });
  await audit(req, 'order_status', 'orders', req.params.id, req.body);
  res.json(out);
}));

adminRouter.patch('/orders/:id/schedule', requireAdmin, body(z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date invalide'),
  note: z.string().trim().max(500).default(''),
})), wrap(async (req, res) => {
  const { rows: [o] } = await q(
    `UPDATE orders SET scheduled_for = $2, schedule_note = $3, updated_at = now()
      WHERE id = $1 AND kind = 'quote' AND status IN ('confirmed','in_production','ready') RETURNING user_id, number, quote_id, scheduled_for`,
    [req.params.id, req.body.date, req.body.note]);
  if (!o) throw conflict('Seule une prestation payée et en cours peut être programmée.');
  const label = new Date(req.body.date + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  await notify(null, o.user_id, 'service_scheduled', 'Prestation programmée', `Votre prestation est prévue le ${label}.${req.body.note ? ' ' + req.body.note : ''}`, `/quotes/${o.quote_id}`);
  await audit(req, 'order_schedule', 'orders', req.params.id, { date: req.body.date });
  res.json({ ok: true });
}));

// ------------------------------------------------------------------ Paiements & journal
adminRouter.get('/payments', requireAdmin, wrap(async (req, res) => {
  const { rows } = await q(
    `SELECT p.id, p.kind, p.amount_pi, p.status, p.memo, p.txid, p.error, p.pi_payment_id, p.created_at, p.completed_at,
            COALESCE(u.display_name, u.username) AS user_name, o.number AS order_number
       FROM payments p JOIN users u ON u.id = p.user_id LEFT JOIN orders o ON o.id = p.order_id
      WHERE ($1::text IS NULL OR p.status = $1) ORDER BY p.created_at DESC LIMIT 500`, [req.query.status || null]);
  res.json(camel(rows));
}));
adminRouter.get('/audit', requireAdmin, wrap(async (_req, res) => {
  const { rows } = await q(`SELECT a.*, u.username FROM audit_log a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 200`);
  res.json(camel(rows));
}));

// ------------------------------------------------------------------ Paramètres
adminRouter.get('/settings', requireAdmin, wrap(async (_req, res) => res.json(await getSettings())));
adminRouter.put('/settings', requireAdmin, body(z.object(
  Object.fromEntries(Object.keys(DEFAULT_SETTINGS).map((k) => [k, k === 'quoteFeePi'
    ? z.string().trim().regex(/^\d+([.,]\d{1,7})?$/, 'montant invalide (ex. 1 ou 0,5)').optional()
    : z.string().max(2000).optional()])),
).strict()), wrap(async (req, res) => {
  for (const [k, v] of Object.entries(req.body)) {
    await q('INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [k, JSON.stringify(v)]);
  }
  await audit(req, 'update', 'settings', null, { keys: Object.keys(req.body) });
  res.json(await getSettings());
}));

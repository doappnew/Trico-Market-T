import { Router } from 'express';
import { z } from 'zod';
import { q, tx } from '../db/pool.js';
import { body, wrap, conflict, notFound } from '../lib/http.js';
import { requireAuth } from '../lib/auth.js';
import { camel, r7 } from '../lib/util.js';
import { notify, notifyAdmins } from '../lib/notify.js';
import { getQuoteFee } from './settings.js';

export const quotesRouter = Router();
quotesRouter.use(requireAuth);

export async function loadQuote(id, user) {
  const { rows } = await q(
    `SELECT qt.*, u.username, u.display_name, o.id AS order_id, o.status AS order_status, o.total_pi AS order_total,
            o.deposit_pi AS order_deposit, o.paid_pi AS order_paid, o.scheduled_for, o.schedule_note
       FROM quotes qt JOIN users u ON u.id = qt.user_id LEFT JOIN orders o ON o.quote_id = qt.id WHERE qt.id = $1`, [id]);
  const r = rows[0];
  if (!r || (user.role !== 'admin' && r.user_id !== user.id)) throw notFound('Demande introuvable');
  return camel(r);
}

const imagesSchema = z.array(z.string().regex(/^\/api\/files\/[0-9a-f-]{36}$/)).max(6).default([]);

quotesRouter.post('/', body(z.object({
  serviceId: z.string().uuid().nullable().optional(),
  serviceTitle: z.string().trim().max(120).optional(),
  description: z.string().trim().min(10, 'décrivez votre besoin (10 caractères minimum)').max(3000),
  quantity: z.number().int().min(1).max(100000).default(1),
  dimensions: z.string().trim().max(300).default(''),
  colors: z.string().trim().max(300).default(''),
  material: z.string().trim().max(300).default(''),
  deadline: z.string().trim().max(120).default(''),
  budgetPi: z.number().positive().max(1e9).nullable().optional(),
  images: imagesSchema,
})), wrap(async (req, res) => {
  const b = req.body;
  let title = b.serviceTitle || 'Demande personnalisée';
  let serviceId = null;
  if (b.serviceId) {
    const { rows: [s] } = await q('SELECT id, title FROM services WHERE id = $1 AND published', [b.serviceId]);
    if (!s) throw notFound('Prestation introuvable');
    title = s.title; serviceId = s.id;
  }
  // La demande est facturée : elle n'est transmise à l'atelier qu'après paiement des frais (statut « pending_fee »).
  const fee = await getQuoteFee();
  const { rows: [qt] } = await q(
    `INSERT INTO quotes (user_id, service_id, service_title, description, quantity, dimensions, colors, material, deadline, budget_pi, images, fee_pi, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
    [req.user.id, serviceId, title, b.description, b.quantity, b.dimensions, b.colors, b.material, b.deadline, b.budgetPi ?? null, JSON.stringify(b.images), fee, fee > 0 ? 'pending_fee' : 'new']);
  if (fee === 0) {
    await notifyAdmins(null, 'quote_new', 'Nouvelle demande de devis', `${req.user.display_name || req.user.username} : ${title}`, `/admin/quotes/${qt.id}`);
    await notify(null, req.user.id, 'quote_received', 'Demande de devis envoyée', `${title} : nous vous répondrons rapidement.`, `/quotes/${qt.id}`);
  }
  res.status(201).json(await loadQuote(qt.id, req.user));
}));

quotesRouter.get('/mine', wrap(async (req, res) => {
  const { rows } = await q(
    `SELECT id, service_title, status, quantity, price_pi, lead_time_days, created_at, updated_at FROM quotes WHERE user_id = $1 ORDER BY updated_at DESC`,
    [req.user.id]);
  res.json(camel(rows));
}));

quotesRouter.get('/:id', wrap(async (req, res) => res.json(await loadQuote(req.params.id, req.user))));

// Réponse du client à une proposition : accepter, refuser ou demander une modification
quotesRouter.post('/:id/respond', body(z.object({
  action: z.enum(['accept', 'refuse', 'revise']),
  message: z.string().trim().max(1000).default(''),
})), wrap(async (req, res) => {
  const { action, message } = req.body;
  await tx(async (c) => {
    const { rows: [qt] } = await c.query('SELECT * FROM quotes WHERE id = $1 AND user_id = $2 FOR UPDATE', [req.params.id, req.user.id]);
    if (!qt) throw notFound('Demande introuvable');
    if (qt.status !== 'quote_sent') throw conflict('Aucun devis en attente de votre réponse.');
    const who = req.user.display_name || req.user.username;
    if (action === 'accept') {
      const total = r7(qt.price_pi);
      const deposit = r7(total * qt.deposit_percent / 100);
      await c.query(
        `INSERT INTO orders (user_id, kind, quote_id, total_pi, deposit_pi) VALUES ($1,'quote',$2,$3,$4)`,
        [req.user.id, qt.id, total, deposit]);
      await c.query(`UPDATE quotes SET status = 'quote_accepted', revision_requested = false, updated_at = now() WHERE id = $1`, [qt.id]);
      await notifyAdmins(c, 'quote_accepted', 'Devis accepté', `${who} : ${qt.service_title}`, `/admin/quotes/${qt.id}`);
      await notify(c, req.user.id, 'quote_accepted', 'Devis accepté', 'Votre commande est créée : procédez au paiement pour la confirmer.', `/quotes/${qt.id}`);
    } else if (action === 'refuse') {
      await c.query(`UPDATE quotes SET status = 'quote_refused', updated_at = now() WHERE id = $1`, [qt.id]);
      await notifyAdmins(c, 'quote_refused', 'Devis refusé', `${who} : ${qt.service_title}`, `/admin/quotes/${qt.id}`);
    } else {
      await c.query(`UPDATE quotes SET status = 'under_review', revision_requested = true, updated_at = now() WHERE id = $1`, [qt.id]);
      if (message) await c.query('INSERT INTO messages (quote_id, sender_id, body) VALUES ($1,$2,$3)', [qt.id, req.user.id, message]);
      await notifyAdmins(c, 'quote_revision', 'Modification de devis demandée', `${who} : ${qt.service_title}`, `/admin/quotes/${qt.id}`);
    }
  });
  res.json(await loadQuote(req.params.id, req.user));
}));

quotesRouter.post('/:id/cancel', wrap(async (req, res) => {
  const open = await q(`SELECT 1 FROM payments WHERE quote_id = $1 AND status = 'approved'`, [req.params.id]);
  if (open.rowCount) throw conflict('Un paiement est en cours, veuillez patienter.');
  const r = await q(
    `UPDATE quotes SET status = 'cancelled', updated_at = now()
      WHERE id = $1 AND user_id = $2 AND status IN ('pending_fee','new','under_review','quote_sent') RETURNING id`, [req.params.id, req.user.id]);
  if (!r.rowCount) throw conflict('Cette demande ne peut plus être annulée.');
  await q(`UPDATE payments SET status = 'cancelled' WHERE quote_id = $1 AND status = 'created'`, [req.params.id]);
  res.json(await loadQuote(req.params.id, req.user));
}));

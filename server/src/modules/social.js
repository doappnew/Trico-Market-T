import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import { q } from '../db/pool.js';
import { config } from '../config.js';
import { body, wrap, bad, notFound, forbidden } from '../lib/http.js';
import { requireAuth } from '../lib/auth.js';
import { camel } from '../lib/util.js';
import { notify, notifyAdmins } from '../lib/notify.js';

// ---------- Notifications
export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);
notificationsRouter.get('/', wrap(async (req, res) => {
  const { rows } = await q('SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100', [req.user.id]);
  res.json({ items: camel(rows), unread: rows.filter((n) => !n.read).length });
}));
notificationsRouter.post('/read', body(z.object({ ids: z.array(z.string().uuid()).max(100).optional() })), wrap(async (req, res) => {
  if (req.body.ids?.length) await q('UPDATE notifications SET read = true WHERE user_id = $1 AND id = ANY($2::uuid[])', [req.user.id, req.body.ids]);
  else await q('UPDATE notifications SET read = true WHERE user_id = $1', [req.user.id]);
  res.json({ ok: true });
}));

// ---------- Messagerie client <-> atelier (rattachée à un devis ou à une commande)
export const messagesRouter = Router();
messagesRouter.use(requireAuth);

async function resolveThread(req) {
  const quoteId = req.query.quoteId || req.body?.quoteId;
  const orderId = req.query.orderId || req.body?.orderId;
  if (!!quoteId === !!orderId) throw bad('Précisez un devis ou une commande.');
  const table = quoteId ? 'quotes' : 'orders';
  const { rows: [t] } = await q(`SELECT id, user_id${quoteId ? ', status' : ''} FROM ${table} WHERE id = $1`, [quoteId || orderId]);
  if (!t) throw notFound('Conversation introuvable');
  if (t.status === 'pending_fee') throw bad('Réglez d\'abord les frais de demande de devis.');
  const isStaff = req.user.role === 'admin';
  if (!isStaff && t.user_id !== req.user.id) throw forbidden();
  return { quoteId: quoteId || null, orderId: orderId || null, ownerId: t.user_id, isStaff };
}

messagesRouter.get('/', wrap(async (req, res) => {
  const t = await resolveThread(req);
  const { rows } = await q(
    `SELECT m.id, m.body, m.created_at, m.sender_id, u.role AS sender_role, COALESCE(u.display_name, u.username) AS sender_name
       FROM messages m JOIN users u ON u.id = m.sender_id
      WHERE ${t.quoteId ? 'm.quote_id' : 'm.order_id'} = $1 ORDER BY m.created_at`, [t.quoteId || t.orderId]);
  res.json(camel(rows));
}));

messagesRouter.post('/', body(z.object({
  quoteId: z.string().uuid().optional(), orderId: z.string().uuid().optional(),
  body: z.string().trim().min(1).max(2000),
})), wrap(async (req, res) => {
  const t = await resolveThread(req);
  await q('INSERT INTO messages (quote_id, order_id, sender_id, body) VALUES ($1,$2,$3,$4)', [t.quoteId, t.orderId, req.user.id, req.body.body]);
  const link = t.quoteId ? `/quotes/${t.quoteId}` : `/orders/${t.orderId}`;
  const adminLink = t.quoteId ? `/admin/quotes/${t.quoteId}` : `/admin/orders`;
  if (t.ownerId === req.user.id) await notifyAdmins(null, 'message', 'Nouveau message client', req.body.body.slice(0, 120), adminLink);
  else await notify(null, t.ownerId, 'message', 'Nouvelle réponse de l\'atelier', req.body.body.slice(0, 120), link);
  res.status(201).json({ ok: true });
}));

// ---------- Téléversement d'images (stockées en base : persistant sur tout hébergement)
export const uploadsRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxUploadBytes, files: 6 } });

function sniff(buf) {
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 12 && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}

uploadsRouter.post('/', requireAuth, upload.array('files', 6), wrap(async (req, res) => {
  if (!req.files?.length) throw bad('Aucun fichier reçu.');
  const out = [];
  for (const f of req.files) {
    const mime = sniff(f.buffer); // le type est déterminé par le contenu, jamais par le nom ou l'en-tête envoyé
    if (!mime) throw bad('Formats acceptés : JPEG, PNG ou WebP.');
    const { rows: [r] } = await q('INSERT INTO uploads (user_id, mime, size, data) VALUES ($1,$2,$3,$4) RETURNING id', [req.user.id, mime, f.size, f.buffer]);
    out.push({ id: r.id, url: `/api/files/${r.id}` });
  }
  res.status(201).json(out);
}));

export const filesRouter = Router();
filesRouter.get('/:id', wrap(async (req, res) => {
  if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) throw notFound();
  const { rows: [f] } = await q('SELECT mime, data FROM uploads WHERE id = $1', [req.params.id]);
  if (!f) throw notFound();
  res.set({ 'Content-Type': f.mime, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
  res.send(f.data);
}));

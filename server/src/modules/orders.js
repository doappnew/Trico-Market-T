import { Router } from 'express';
import { z } from 'zod';
import { q, tx } from '../db/pool.js';
import { body, wrap, bad, conflict, notFound } from '../lib/http.js';
import { requireAuth } from '../lib/auth.js';
import { camel, r7, DEPARTMENTS } from '../lib/util.js';
import { notify, notifyAdmins } from '../lib/notify.js';

export const ordersRouter = Router();
ordersRouter.use(requireAuth);

/** Remet en stock les articles d'une commande non payée / annulée (idempotent). */
export async function releaseStock(db, orderId) {
  const { rows } = await db.query('SELECT stock_reserved FROM orders WHERE id = $1 FOR UPDATE', [orderId]);
  if (!rows[0]?.stock_reserved) return;
  await db.query(
    `UPDATE products p SET stock_qty = p.stock_qty + i.qty
       FROM order_items i WHERE i.order_id = $1 AND i.product_id = p.id AND i.availability = 'in_stock'`,
    [orderId],
  );
  await db.query('UPDATE orders SET stock_reserved = false WHERE id = $1', [orderId]);
}

export async function loadOrder(id, user) {
  const { rows } = await q('SELECT o.*, u.username, u.display_name FROM orders o JOIN users u ON u.id = o.user_id WHERE o.id = $1', [id]);
  const o = rows[0];
  if (!o || (user.role !== 'admin' && o.user_id !== user.id)) throw notFound('Commande introuvable');
  const [items, pays] = await Promise.all([
    q('SELECT * FROM order_items WHERE order_id = $1 ORDER BY name', [id]),
    q('SELECT id, amount_pi, status, created_at, completed_at, txid FROM payments WHERE order_id = $1 ORDER BY created_at DESC', [id]),
  ]);
  return { ...camel(o), items: camel(items.rows), payments: camel(pays.rows) };
}

const deliverySchema = z.object({
  name: z.string().trim().min(2, 'indiquez le nom du destinataire').max(100),
  phone: z.string().trim().regex(/^\+?[0-9 ]{8,20}$/, 'numéro de téléphone invalide'),
  department: z.enum(DEPARTMENTS, { errorMap: () => ({ message: 'choisissez un département du Bénin' }) }),
  commune: z.string().trim().min(2, 'indiquez la commune').max(100),
  district: z.string().trim().max(100).default(''),
  address: z.string().trim().min(3, 'indiquez l\'adresse ou le repère de livraison').max(300),
  landmark: z.string().trim().max(300).default(''),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
});

ordersRouter.post('/', body(z.object({
  delivery: deliverySchema,
  items: z.array(z.object({ productId: z.string().uuid(), qty: z.number().int().min(1).max(100) })).min(1).max(30),
  note: z.string().trim().max(1000).default(''),
})), wrap(async (req, res) => {
  // fusionne les lignes identiques
  const wanted = new Map();
  for (const it of req.body.items) wanted.set(it.productId, (wanted.get(it.productId) || 0) + it.qty);

  const order = await tx(async (c) => {
    const ids = [...wanted.keys()].sort();
    const { rows: products } = await c.query('SELECT * FROM products WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE', [ids]);
    if (products.length !== ids.length) throw bad('Un produit du panier n\'est plus disponible.', 'unavailable');
    let total = 0;
    for (const p of products) {
      const qty = wanted.get(p.id);
      if (!p.published) throw bad(`« ${p.name} » n'est plus en vente.`, 'unavailable');
      if (p.availability === 'in_stock' && p.stock_qty < qty) throw conflict(`Stock insuffisant pour « ${p.name} » (${p.stock_qty} restant).`, 'stock');
      total += Number(p.price_pi) * qty;
    }
    total = r7(total);
    const { rows: [o] } = await c.query(
      `INSERT INTO orders (user_id, kind, total_pi, deposit_pi, note, stock_reserved, delivery) VALUES ($1,'products',$2,$2,$3,true,$4) RETURNING *`,
      [req.user.id, total, req.body.note, JSON.stringify(req.body.delivery)],
    );
    for (const p of products) {
      const qty = wanted.get(p.id);
      await c.query('INSERT INTO order_items (order_id, product_id, name, unit_price_pi, qty, availability) VALUES ($1,$2,$3,$4,$5,$6)',
        [o.id, p.id, p.name, p.price_pi, qty, p.availability]);
      if (p.availability === 'in_stock') await c.query('UPDATE products SET stock_qty = stock_qty - $2 WHERE id = $1', [p.id, qty]);
    }
    return o;
  });
  res.status(201).json(await loadOrder(order.id, req.user));
}));

ordersRouter.get('/mine', wrap(async (req, res) => {
  const { rows } = await q(
    `SELECT o.*, (SELECT string_agg(name, ', ' ORDER BY name) FROM order_items WHERE order_id = o.id) AS summary,
            s.service_title AS service_title
       FROM orders o LEFT JOIN quotes s ON s.id = o.quote_id
      WHERE o.user_id = $1 ORDER BY o.created_at DESC`, [req.user.id]);
  res.json(camel(rows));
}));

ordersRouter.get('/:id', wrap(async (req, res) => res.json(await loadOrder(req.params.id, req.user))));

ordersRouter.post('/:id/cancel', wrap(async (req, res) => {
  await tx(async (c) => {
    const { rows: [o] } = await c.query('SELECT * FROM orders WHERE id = $1 AND user_id = $2 FOR UPDATE', [req.params.id, req.user.id]);
    if (!o) throw notFound('Commande introuvable');
    if (o.status !== 'pending_payment') throw conflict('Seule une commande non payée peut être annulée ici.');
    const open = await c.query(`SELECT 1 FROM payments WHERE order_id = $1 AND status = 'approved'`, [o.id]);
    if (open.rowCount) throw conflict('Un paiement est en cours, veuillez patienter.');
    await c.query(`UPDATE payments SET status = 'cancelled' WHERE order_id = $1 AND status = 'created'`, [o.id]);
    await releaseStock(c, o.id);
    await c.query(`UPDATE orders SET status = 'cancelled', updated_at = now() WHERE id = $1`, [o.id]);
    if (o.quote_id) await c.query(`UPDATE quotes SET status = 'cancelled', updated_at = now() WHERE id = $1`, [o.quote_id]);
  });
  res.json(await loadOrder(req.params.id, req.user));
}));

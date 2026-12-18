import { q, tx } from '../db/pool.js';
import { config } from '../config.js';
import { releaseStock } from '../modules/orders.js';

/** Libère les stocks / places réservés par des commandes et inscriptions jamais payées. */
export async function sweep() {
  const ttl = config.unpaidOrderTtlMinutes;
  await q(`UPDATE payments SET status = 'cancelled' WHERE status = 'created' AND pi_payment_id IS NULL AND created_at < now() - interval '30 minutes'`);
  const { rows } = await q(
    `SELECT id FROM orders o WHERE o.status = 'pending_payment' AND o.kind = 'products' AND o.created_at < now() - ($1 || ' minutes')::interval
       AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.id AND p.status = 'approved')`, [String(ttl)]);
  for (const { id } of rows) {
    await tx(async (c) => {
      await releaseStock(c, id);
      await c.query(`UPDATE orders SET status = 'cancelled', updated_at = now() WHERE id = $1 AND status = 'pending_payment'`, [id]);
    });
  }
  await q(
    `UPDATE enrollments e SET status = 'cancelled', updated_at = now()
      WHERE e.status = 'pending_payment' AND e.created_at < now() - ($1 || ' minutes')::interval
        AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.enrollment_id = e.id AND p.status = 'approved')`, [String(ttl)]);
}

export function startSweeper() {
  const t = setInterval(() => sweep().catch((e) => console.error('sweep', e.message)), 5 * 60 * 1000);
  t.unref();
  return t;
}

import { Router } from 'express';
import { z } from 'zod';
import { q, tx } from '../db/pool.js';
import { body, wrap, bad, conflict, notFound, forbidden, HttpError } from '../lib/http.js';
import { requireAuth } from '../lib/auth.js';
import { piGetPayment, piApprove, piComplete, piCancel } from '../lib/pi.js';
import { camel, r7, sameAmount } from '../lib/util.js';
import { notify, notifyAdmins } from '../lib/notify.js';
import { getSettings } from './settings.js';

export const paymentsRouter = Router();
paymentsRouter.use(requireAuth);

const uuid = z.string().uuid();
const piId = z.string().min(5).max(200).regex(/^[A-Za-z0-9_-]+$/);

/**
 * Règle de sécurité centrale : le montant et la cible (commande / inscription) sont décidés ICI, côté serveur.
 * Un paiement n'est jamais considéré comme réussi sur la foi du navigateur : on relit le paiement chez Pi.
 */
paymentsRouter.post('/intent', body(z.object({ kind: z.enum(['order', 'enrollment', 'quote_fee']), id: uuid })), wrap(async (req, res) => {
  const { appName } = await getSettings();
  const pay = await tx(async (c) => {
    let amount, memo, orderId = null, enrollmentId = null, quoteId = null;
    if (req.body.kind === 'order') {
      const { rows: [o] } = await c.query('SELECT * FROM orders WHERE id = $1 AND user_id = $2 FOR UPDATE', [req.body.id, req.user.id]);
      if (!o) throw notFound('Commande introuvable');
      if (o.status === 'cancelled') throw conflict('Cette commande est annulée.', 'cancelled');
      const remaining = r7(o.total_pi - o.paid_pi);
      if (Number(o.paid_pi) === 0 && o.status === 'pending_payment') amount = Number(o.deposit_pi);
      else if (['confirmed', 'in_production', 'ready'].includes(o.status) && remaining > 0) amount = remaining;
      else throw conflict('Rien à payer sur cette commande.', 'nothing_due');
      orderId = o.id;
      memo = `${appName} · Commande n°${o.number}${amount < o.total_pi ? (Number(o.paid_pi) === 0 ? ' (acompte)' : ' (solde)') : ''}`;
    } else if (req.body.kind === 'quote_fee') {
      const { rows: [qt] } = await c.query('SELECT * FROM quotes WHERE id = $1 AND user_id = $2 FOR UPDATE', [req.body.id, req.user.id]);
      if (!qt) throw notFound('Demande introuvable');
      if (qt.status !== 'pending_fee') throw conflict('Les frais de cette demande sont déjà réglés ou la demande est clôturée.', 'nothing_due');
      amount = Number(qt.fee_pi); quoteId = qt.id;
      memo = `${appName} · Frais de demande de devis`.slice(0, 140);
    } else {
      const { rows: [e] } = await c.query(
        'SELECT e.*, c.title FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.id = $1 AND e.user_id = $2 FOR UPDATE', [req.body.id, req.user.id]);
      if (!e) throw notFound('Inscription introuvable');
      if (e.status !== 'pending_payment') throw conflict('Cette inscription n\'attend pas de paiement.', 'nothing_due');
      amount = Number(e.amount_pi); enrollmentId = e.id;
      memo = `${appName} · Formation : ${e.title}`.slice(0, 140);
    }
    const { rows: [open] } = await c.query(
      `SELECT * FROM payments WHERE (order_id = $1 OR enrollment_id = $2 OR quote_id = $3) AND status IN ('created','approved') FOR UPDATE`, [orderId, enrollmentId, quoteId]);
    if (open) {
      if (open.status === 'created' && !open.pi_payment_id) {
        const { rows: [u] } = await c.query('UPDATE payments SET amount_pi = $2, memo = $3 WHERE id = $1 RETURNING *', [open.id, amount, memo]);
        return u; // reprise d'une tentative abandonnée avant l'approbation : pas de doublon
      }
      throw conflict('Un paiement est déjà en cours pour cet élément. Rouvrez l\'application pour le régler.', 'payment_in_progress');
    }
    const { rows: [p] } = await c.query(
      `INSERT INTO payments (user_id, kind, order_id, enrollment_id, quote_id, amount_pi, memo) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [req.user.id, req.body.kind, orderId, enrollmentId, quoteId, amount, memo]);
    return p;
  });
  res.status(201).json({ paymentRef: pay.id, amount: pay.amount_pi, memo: pay.memo });
}));

async function assertTargetPayable(row) {
  if (row.kind === 'order') {
    const { rows: [o] } = await q('SELECT status, paid_pi, total_pi FROM orders WHERE id = $1', [row.order_id]);
    if (!o || o.status === 'cancelled' || o.paid_pi >= o.total_pi) throw conflict('Cette commande ne peut plus être payée.', 'not_payable');
  } else if (row.kind === 'quote_fee') {
    const { rows: [qt] } = await q('SELECT status FROM quotes WHERE id = $1', [row.quote_id]);
    if (!qt || qt.status !== 'pending_fee') throw conflict('Cette demande ne peut plus être payée.', 'not_payable');
  } else {
    const { rows: [e] } = await q('SELECT status FROM enrollments WHERE id = $1', [row.enrollment_id]);
    if (!e || e.status !== 'pending_payment') throw conflict('Cette inscription ne peut plus être payée.', 'not_payable');
  }
}

/** Relit le paiement chez Pi et vérifie qu'il appartient bien à l'utilisateur connecté et à l'enregistrement local. */
async function verifiedPiPayment(req, piPaymentId, row) {
  const pp = await piGetPayment(piPaymentId);
  if (!pp || pp.user_uid !== req.user.pi_uid) throw forbidden('Ce paiement n\'appartient pas à votre compte.');
  if (row && !sameAmount(pp.amount, row.amount_pi)) throw bad('Montant du paiement incohérent.', 'amount_mismatch');
  return pp;
}

paymentsRouter.post('/approve', body(z.object({ piPaymentId: piId })), wrap(async (req, res) => {
  const id = req.body.piPaymentId;
  const pp = await piGetPayment(id);
  if (!pp || pp.user_uid !== req.user.pi_uid) throw forbidden('Ce paiement n\'appartient pas à votre compte.');
  const ref = pp.metadata?.paymentRef;
  if (!uuid.safeParse(ref).success) throw bad('Paiement inconnu.', 'unknown_payment');
  const { rows: [row] } = await q('SELECT * FROM payments WHERE id = $1 AND user_id = $2', [ref, req.user.id]);
  if (!row) throw notFound('Paiement inconnu.');
  if (!sameAmount(pp.amount, row.amount_pi)) throw bad('Montant du paiement incohérent.', 'amount_mismatch');
  if (row.pi_payment_id && row.pi_payment_id !== id) throw conflict('Ce paiement est déjà associé à une autre transaction Pi.');
  if (['completed', 'cancelled', 'failed'].includes(row.status)) throw conflict('Ce paiement n\'est plus actif.', 'closed');
  await assertTargetPayable(row);
  await q('UPDATE payments SET pi_payment_id = $2 WHERE id = $1 AND (pi_payment_id IS NULL OR pi_payment_id = $2)', [row.id, id]);
  if (!pp.status?.developer_approved) await piApprove(id);
  await q(`UPDATE payments SET status = 'approved', approved_at = COALESCE(approved_at, now()) WHERE id = $1 AND status IN ('created','approved')`, [row.id]);
  res.json({ ok: true });
}));

/** Enregistre le paiement comme réussi et délivre la commande / l'inscription. Idempotent. */
export async function settle(paymentRowId, txid) {
  return tx(async (c) => {
    const { rows: [p] } = await c.query('SELECT * FROM payments WHERE id = $1 FOR UPDATE', [paymentRowId]);
    if (!p || p.status === 'completed') return { already: true };
    await c.query(`UPDATE payments SET status = 'completed', txid = $2, completed_at = now(), error = NULL WHERE id = $1`, [p.id, txid]);
    if (p.kind === 'order') {
      const { rows: [o] } = await c.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [p.order_id]);
      if (o.status === 'cancelled') {
        await c.query(`UPDATE payments SET error = 'paid_after_cancellation' WHERE id = $1`, [p.id]);
        await notifyAdmins(c, 'refund_needed', 'Remboursement à traiter', `Commande n°${o.number} annulée mais payée (${p.amount_pi} π).`, '/admin/payments');
        await notify(c, o.user_id, 'payment_confirmed', 'Paiement reçu', 'Votre commande était annulée : l\'atelier vous contactera pour le remboursement.', '/activities');
        return { already: false };
      }
      const paid = r7(Number(o.paid_pi) + Number(p.amount_pi));
      const first = o.status === 'pending_payment';
      await c.query(`UPDATE orders SET paid_pi = $2, status = CASE WHEN status = 'pending_payment' THEN 'confirmed' ELSE status END, updated_at = now() WHERE id = $1`, [o.id, paid]);
      if (first && o.quote_id) await c.query(`UPDATE quotes SET status = 'order_confirmed', updated_at = now() WHERE id = $1 AND status = 'quote_accepted'`, [o.quote_id]);
      await notify(c, o.user_id, 'payment_confirmed', 'Paiement confirmé', `${p.amount_pi} π reçus pour la commande n°${o.number}.`, o.quote_id ? `/quotes/${o.quote_id}` : `/orders/${o.id}`);
      if (first) await notify(c, o.user_id, 'order_confirmed', 'Commande confirmée', `Commande n°${o.number} confirmée.`, o.quote_id ? `/quotes/${o.quote_id}` : `/orders/${o.id}`);
      await notifyAdmins(c, 'payment_confirmed', 'Paiement confirmé', `Commande n°${o.number} : ${p.amount_pi} π`, '/admin/orders');
    } else if (p.kind === 'quote_fee') {
      const { rows: [qt] } = await c.query('SELECT * FROM quotes WHERE id = $1 FOR UPDATE', [p.quote_id]);
      if (qt.status !== 'pending_fee') {
        await c.query(`UPDATE payments SET error = 'paid_in_status_' || $2 WHERE id = $1`, [p.id, qt.status]);
        await notifyAdmins(c, 'refund_needed', 'Remboursement à traiter', `Frais de devis payés (${p.amount_pi} π) sur une demande « ${qt.status} ».`, '/admin/payments');
        return { already: false };
      }
      await c.query(`UPDATE quotes SET status = 'new', updated_at = now() WHERE id = $1`, [qt.id]);
      await notify(c, qt.user_id, 'payment_confirmed', 'Frais de devis réglés', `${p.amount_pi} π reçus. Votre demande est transmise à l'atelier.`, `/quotes/${qt.id}`);
      await notify(c, qt.user_id, 'quote_received', 'Demande de devis envoyée', `${qt.service_title} : nous vous répondrons rapidement.`, `/quotes/${qt.id}`);
      await notifyAdmins(c, 'quote_new', 'Nouvelle demande de devis', `${qt.service_title} (frais payés : ${p.amount_pi} π)`, `/admin/quotes/${qt.id}`);
    } else {
      const { rows: [e] } = await c.query('SELECT e.*, c.title FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.id = $1 FOR UPDATE', [p.enrollment_id]);
      if (e.status !== 'pending_payment') {
        await c.query(`UPDATE payments SET error = 'paid_in_status_' || $2 WHERE id = $1`, [p.id, e.status]);
        await notifyAdmins(c, 'refund_needed', 'Remboursement à traiter', `Inscription ${e.title} payée alors qu'elle était « ${e.status} ».`, '/admin/payments');
        return { already: false };
      }
      await c.query(`UPDATE enrollments SET status = 'confirmed', updated_at = now() WHERE id = $1`, [e.id]);
      await notify(c, e.user_id, 'payment_confirmed', 'Paiement confirmé', `${p.amount_pi} π reçus : ${e.title}.`, '/activities');
      await notify(c, e.user_id, 'enrollment_confirmed', 'Inscription confirmée', e.title, '/activities');
      await notifyAdmins(c, 'payment_confirmed', 'Paiement confirmé', `Inscription : ${e.title} (${p.amount_pi} π)`, '/admin/enrollments');
    }
    return { already: false };
  });
}

paymentsRouter.post('/complete', body(z.object({ piPaymentId: piId, txid: z.string().min(5).max(200) })), wrap(async (req, res) => {
  const { piPaymentId, txid } = req.body;
  const { rows: [row] } = await q('SELECT * FROM payments WHERE pi_payment_id = $1 AND user_id = $2', [piPaymentId, req.user.id]);
  if (!row) throw notFound('Paiement inconnu.');
  if (row.status === 'completed') return res.json({ ok: true, already: true });
  if (row.status === 'cancelled' || row.status === 'failed') throw conflict('Ce paiement a été annulé.', 'closed');
  const pp = await verifiedPiPayment(req, piPaymentId, row);
  if (pp.status?.cancelled || pp.status?.user_cancelled) throw conflict('Ce paiement a été annulé chez Pi.', 'closed');
  if (!pp.transaction?.txid || pp.transaction.txid !== txid) throw bad('Transaction introuvable ou incohérente.', 'txid_mismatch');
  if (pp.transaction.verified === false) throw conflict('Transaction non vérifiée par Pi.', 'tx_unverified');
  if (!pp.status?.developer_completed) await piComplete(piPaymentId, txid);
  await settle(row.id, txid);
  res.json({ ok: true });
}));

paymentsRouter.post('/cancel', body(z.object({
  paymentRef: uuid.optional(), piPaymentId: piId.optional(), failed: z.boolean().default(false), error: z.string().max(200).optional(),
})), wrap(async (req, res) => {
  const { paymentRef, piPaymentId, failed, error } = req.body;
  if (!paymentRef && !piPaymentId) throw bad('Paiement non précisé.');
  await q(
    `UPDATE payments SET status = $3, error = $4 WHERE user_id = $1 AND status IN ('created','approved')
       AND (id = $2::uuid OR pi_payment_id = $5)`,
    [req.user.id, paymentRef || null, failed ? 'failed' : 'cancelled', error ?? null, piPaymentId || null]);
  res.json({ ok: true });
}));

// Paiement incomplet détecté par le SDK à la connexion (onIncompletePaymentFound)
paymentsRouter.post('/incomplete', body(z.object({ payment: z.object({ identifier: piId }).passthrough() })), wrap(async (req, res) => {
  const id = req.body.payment.identifier;
  const pp = await piGetPayment(id);
  if (!pp || pp.user_uid !== req.user.pi_uid) throw forbidden();
  const ref = uuid.safeParse(pp.metadata?.paymentRef).success ? pp.metadata.paymentRef : null;
  const { rows: [row] } = await q(
    'SELECT * FROM payments WHERE user_id = $1 AND (pi_payment_id = $2 OR id = $3::uuid)', [req.user.id, id, ref]);

  if (pp.status?.cancelled || pp.status?.user_cancelled) {
    if (row && !['completed'].includes(row.status)) await q(`UPDATE payments SET status = 'cancelled' WHERE id = $1`, [row.id]);
    return res.json({ resolved: 'cancelled' });
  }
  if (pp.transaction?.txid) {
    if (!row || !sameAmount(pp.amount, row.amount_pi)) {
      console.error('payments: paiement incomplet sans enregistrement local correspondant');
      return res.json({ resolved: 'unknown' });
    }
    if (!row.pi_payment_id) await q('UPDATE payments SET pi_payment_id = $2 WHERE id = $1 AND pi_payment_id IS NULL', [row.id, id]);
    if (!pp.status?.developer_completed) await piComplete(id, pp.transaction.txid);
    await settle(row.id, pp.transaction.txid);
    return res.json({ resolved: 'completed' });
  }
  // Pas de transaction : rien n'a été débité, on libère le paiement pour permettre un nouvel essai.
  try { await piCancel(id); } catch (e) { /* déjà annulé côté Pi */ }
  if (row && row.status !== 'completed') await q(`UPDATE payments SET status = 'cancelled' WHERE id = $1`, [row.id]);
  res.json({ resolved: 'cancelled' });
}));

paymentsRouter.get('/mine', wrap(async (req, res) => {
  const { rows } = await q(
    `SELECT p.id, p.kind, p.amount_pi, p.status, p.memo, p.txid, p.created_at, p.completed_at, p.order_id, p.enrollment_id
       FROM payments p WHERE p.user_id = $1 AND p.status <> 'created' ORDER BY p.created_at DESC LIMIT 200`, [req.user.id]);
  res.json(camel(rows));
}));

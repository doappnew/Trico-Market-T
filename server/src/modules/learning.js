import { Router } from 'express';
import { z } from 'zod';
import { q, tx } from '../db/pool.js';
import { body, wrap, bad, conflict, notFound } from '../lib/http.js';
import { requireAuth } from '../lib/auth.js';
import { camel } from '../lib/util.js';
import { notify, notifyAdmins } from '../lib/notify.js';

export const enrollmentsRouter = Router();
enrollmentsRouter.use(requireAuth);

const mineSelect = `SELECT e.*, c.title AS course_title, c.slug AS course_slug, c.location, c.duration, c.images AS course_images, c.price_pi
  FROM enrollments e JOIN courses c ON c.id = e.course_id`;

enrollmentsRouter.post('/', body(z.object({
  courseId: z.string().uuid(),
  message: z.string().trim().max(1000).default(''),
  phone: z.string().trim().max(30).default(''),
})), wrap(async (req, res) => {
  const { courseId, message, phone } = req.body;
  const out = await tx(async (c) => {
    const { rows: [course] } = await c.query('SELECT * FROM courses WHERE id = $1 FOR UPDATE', [courseId]);
    if (!course || !course.published) throw notFound('Formation introuvable');
    const { rows: [existing] } = await c.query(
      `SELECT * FROM enrollments WHERE user_id = $1 AND course_id = $2 AND status IN ('pending_payment','pending','confirmed')`,
      [req.user.id, courseId]);
    if (existing) {
      if (existing.status === 'pending_payment') return { enrollment: existing, created: false }; // reprendre le paiement
      throw conflict('Vous êtes déjà inscrit à cette formation.', 'already_enrolled');
    }
    const { rows: [{ taken }] } = await c.query(
      `SELECT COUNT(*)::int AS taken FROM enrollments WHERE course_id = $1 AND status IN ('pending_payment','pending','confirmed')`, [courseId]);
    if (taken >= course.seats) throw conflict('Cette formation est complète.', 'full');
    const price = Number(course.price_pi);
    const { rows: [e] } = await c.query(
      `INSERT INTO enrollments (user_id, course_id, status, amount_pi, message, phone) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [req.user.id, courseId, price > 0 ? 'pending_payment' : 'pending', price, message, phone]);
    // Notification : administrateurs + formateur de la formation (le paiement, s'il y en a un, sera confirmé ensuite)
    const who = req.user.display_name || req.user.username;
    await notifyAdmins(c, 'enrollment_new', 'Nouvelle inscription', `${who} → ${course.title}`, '/admin/enrollments');
    if (course.trainer_id) await notify(c, course.trainer_id, 'enrollment_new', 'Nouvelle inscription', `${who} → ${course.title}`, '/admin/enrollments');
    if (price === 0) await notify(c, req.user.id, 'enrollment_received', 'Demande d\'inscription envoyée', `${course.title} : en attente de confirmation.`, '/activities');
    return { enrollment: e, created: true };
  });
  res.status(out.created ? 201 : 200).json(camel(out.enrollment));
}));

enrollmentsRouter.get('/mine', wrap(async (req, res) => {
  const { rows } = await q(`${mineSelect} WHERE e.user_id = $1 ORDER BY e.created_at DESC`, [req.user.id]);
  res.json(camel(rows));
}));

enrollmentsRouter.post('/:id/cancel', wrap(async (req, res) => {
  await tx(async (c) => {
    const { rows: [e] } = await c.query('SELECT * FROM enrollments WHERE id = $1 AND user_id = $2 FOR UPDATE', [req.params.id, req.user.id]);
    if (!e) throw notFound('Inscription introuvable');
    if (!['pending_payment', 'pending'].includes(e.status)) throw conflict('Cette inscription ne peut plus être annulée ici, contactez l\'atelier.');
    const open = await c.query(`SELECT 1 FROM payments WHERE enrollment_id = $1 AND status = 'approved'`, [e.id]);
    if (open.rowCount) throw conflict('Un paiement est en cours, veuillez patienter.');
    await c.query(`UPDATE payments SET status = 'cancelled' WHERE enrollment_id = $1 AND status = 'created'`, [e.id]);
    await c.query(`UPDATE enrollments SET status = 'cancelled', updated_at = now() WHERE id = $1`, [e.id]);
  });
  res.json({ ok: true });
}));

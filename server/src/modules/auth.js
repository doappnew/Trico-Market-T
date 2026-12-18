import { Router } from 'express';
import { z } from 'zod';
import { q } from '../db/pool.js';
import { config } from '../config.js';
import { body, wrap, HttpError } from '../lib/http.js';
import { piMe } from '../lib/pi.js';
import { requireAuth, signToken, publicUser } from '../lib/auth.js';
import { audit } from '../lib/notify.js';

export const authRouter = Router();

async function upsertPiUser(uid, username) {
  const isAdmin = config.adminPiUsernames.includes(String(username).toLowerCase());
  const { rows } = await q(
    `INSERT INTO users (pi_uid, username, display_name, role, last_login)
     VALUES ($1,$2,$2,$3, now())
     ON CONFLICT (pi_uid) DO UPDATE SET username = EXCLUDED.username, last_login = now(),
       role = CASE WHEN $3 = 'admin' THEN 'admin' ELSE users.role END
     RETURNING *`,
    [uid, username, isAdmin ? 'admin' : 'client'],
  );
  return rows[0];
}

// Connexion Pi : seul l'accessToken est envoyé ; l'identité est vérifiée côté serveur auprès de l'API Pi.
authRouter.post('/pi', body(z.object({ accessToken: z.string().min(10).max(4000) })), wrap(async (req, res) => {
  const me = await piMe(req.body.accessToken);
  if (!me?.uid || !me?.username) throw new HttpError(401, 'Identité Pi invalide.', 'auth');
  const user = await upsertPiUser(me.uid, me.username);
  if (!user.active) throw new HttpError(403, 'Compte désactivé.');
  await audit({ user, ip: req.ip }, 'login', 'user', user.id);
  res.json({ token: signToken(user.id), user: publicUser(user) });
}));

// Connexion de développement : jamais active en production, ne sert qu'à tester l'interface hors Pi Browser.
if (config.allowDevLogin) {
  authRouter.post('/dev', body(z.object({ username: z.string().min(2).max(40).regex(/^[a-zA-Z0-9_.-]+$/) })), wrap(async (req, res) => {
    const user = await upsertPiUser(`dev-${req.body.username.toLowerCase()}`, req.body.username);
    res.json({ token: signToken(user.id), user: publicUser(user) });
  }));
}

export const meRouter = Router();
meRouter.use(requireAuth);
meRouter.get('/', (req, res) => res.json({ user: publicUser(req.user) }));
meRouter.patch('/', body(z.object({
  displayName: z.string().trim().max(80).optional(),
  email: z.string().trim().email().max(120).or(z.literal('')).optional(),
  phone: z.string().trim().max(30).optional(),
  city: z.string().trim().max(80).optional(),
})), wrap(async (req, res) => {
  const b = req.body;
  const { rows } = await q(
    `UPDATE users SET display_name = COALESCE($2, display_name), email = COALESCE($3, email),
       phone = COALESCE($4, phone), city = COALESCE($5, city) WHERE id = $1 RETURNING *`,
    [req.user.id, b.displayName ?? null, b.email ?? null, b.phone ?? null, b.city ?? null],
  );
  res.json({ user: publicUser(rows[0]) });
}));

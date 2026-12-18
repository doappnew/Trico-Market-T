import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { q } from '../db/pool.js';
import { HttpError, forbidden } from './http.js';

export const signToken = (userId) => jwt.sign({ sub: userId }, config.jwtSecret, { expiresIn: config.jwtTtl });

async function loadUser(req) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) return null;
  let payload;
  try { payload = jwt.verify(h.slice(7), config.jwtSecret); } catch { return null; }
  // le rôle est relu en base à chaque appel
  const { rows } = await q('SELECT * FROM users WHERE id = $1', [payload.sub]);
  const u = rows[0];
  return u && u.active ? u : null;
}

export const optionalAuth = async (req, _res, next) => {
  try { req.user = await loadUser(req); next(); } catch (e) { next(e); }
};

export const requireAuth = async (req, _res, next) => {
  try {
    const u = await loadUser(req);
    if (!u) throw new HttpError(401, 'Connexion requise', 'auth');
    req.user = u;
    next();
  } catch (e) { next(e); }
};

export const requireRole = (...roles) => [requireAuth, (req, _res, next) => (roles.includes(req.user.role) ? next() : next(forbidden()))];
export const requireAdmin = requireRole('admin');
export const requireStaff = requireRole('admin', 'trainer');

export const publicUser = (u) => ({
  id: u.id, username: u.username, displayName: u.display_name, email: u.email,
  phone: u.phone, city: u.city, role: u.role, createdAt: u.created_at,
});

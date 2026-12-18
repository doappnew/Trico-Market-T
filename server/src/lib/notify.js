import { q } from '../db/pool.js';

/** `db` peut être le pool ou un client de transaction. */
export async function notify(db, userId, type, title, body = '', link = null) {
  await (db || { query: q }).query(
    'INSERT INTO notifications (user_id, type, title, body, link) VALUES ($1,$2,$3,$4,$5)',
    [userId, type, title, body, link],
  );
}

export async function notifyAdmins(db, type, title, body = '', link = null) {
  await (db || { query: q }).query(
    `INSERT INTO notifications (user_id, type, title, body, link)
     SELECT id, $1, $2, $3, $4 FROM users WHERE role = 'admin' AND active`,
    [type, title, body, link],
  );
}

export async function audit(req, action, entity, entityId, meta) {
  try {
    await q('INSERT INTO audit_log (user_id, action, entity, entity_id, meta, ip) VALUES ($1,$2,$3,$4,$5,$6)',
      [req?.user?.id ?? null, action, entity ?? null, entityId ? String(entityId) : null, meta ? JSON.stringify(meta) : null, req?.ip ?? null]);
  } catch (e) { console.error('audit', e.message); }
}

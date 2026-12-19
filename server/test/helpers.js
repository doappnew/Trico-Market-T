import express from 'express';
import pg from 'pg';

/** Faux serveur Pi Platform API (tests uniquement) : reproduit /v2/me et /v2/payments/*. */
export async function startMockPi() {
  const payments = new Map();
  const log = [];
  const app = express();
  app.use(express.json());
  app.get('/v2/me', (req, res) => {
    const t = (req.headers.authorization || '').replace('Bearer ', '');
    if (!t.startsWith('tok_')) return res.status(401).json({ error: 'unauthorized' });
    const name = t.split('_')[1];
    res.json({ uid: `uid_${name}`, username: name });
  });
  const keyOk = (req, res) => (req.headers.authorization === 'Key testkey' ? true : (res.status(401).json({ error: 'unauthorized' }), false));
  app.get('/v2/payments/:id', (req, res) => {
    if (!keyOk(req, res)) return;
    const p = payments.get(req.params.id);
    p ? res.json(p) : res.status(404).json({ error: 'payment_not_found' });
  });
  app.post('/v2/payments/:id/approve', (req, res) => {
    if (!keyOk(req, res)) return;
    const p = payments.get(req.params.id);
    if (!p) return res.status(404).json({ error: 'payment_not_found' });
    p.status.developer_approved = true; log.push(['approve', p.identifier]); res.json(p);
  });
  app.post('/v2/payments/:id/complete', (req, res) => {
    if (!keyOk(req, res)) return;
    const p = payments.get(req.params.id);
    if (!p) return res.status(404).json({ error: 'payment_not_found' });
    if (!p.transaction || p.transaction.txid !== req.body.txid) return res.status(400).json({ error: 'invalid_txid' });
    p.status.developer_completed = true; log.push(['complete', p.identifier]); res.json(p);
  });
  app.post('/v2/payments/:id/cancel', (req, res) => {
    if (!keyOk(req, res)) return;
    const p = payments.get(req.params.id);
    if (!p) return res.status(404).json({ error: 'payment_not_found' });
    p.status.cancelled = true; log.push(['cancel', p.identifier]); res.json(p);
  });
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  let n = 0;
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    log, payments,
    /** Simule ce que fait le Pi SDK dans le navigateur : création du paiement chez Pi. */
    create({ username, amount, metadata }) {
      const identifier = `PAY${String(++n).padStart(6, '0')}abc`;
      const p = { identifier, user_uid: `uid_${username}`, amount, memo: 'test', metadata, status: { developer_approved: false, transaction_verified: false, developer_completed: false, cancelled: false, user_cancelled: false }, transaction: null };
      payments.set(identifier, p);
      return identifier;
    },
    /** L'utilisateur signe la transaction dans son portefeuille. */
    sign(identifier) {
      const p = payments.get(identifier);
      p.transaction = { txid: `tx_${identifier}`, verified: true };
      p.status.transaction_verified = true;
      return p.transaction.txid;
    },
    close: () => server.close(),
  };
}

export async function resetDb(url) {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  await c.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await c.end();
}

export async function boot() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL (base PostgreSQL jetable) est requise pour les tests.');
  await resetDb(url);
  const mock = await startMockPi();
  Object.assign(process.env, {
    DATABASE_URL: url, PI_API_BASE: mock.url, PI_API_KEY: 'testkey', ADMIN_PI_USERNAMES: 'boss', NODE_ENV: 'test',
  });
  const { migrate } = await import('../src/db/migrate.js');
  const { seed } = await import('../src/db/seed.js');
  const { createApp } = await import('../src/app.js');
  const { pool } = await import('../src/db/pool.js');
  await migrate(() => {});
  await seed();
  const server = await new Promise((r) => { const s = createApp().listen(0, () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;

  // Le catalogue exige une connexion Pi : les lectures du catalogue sans jeton explicite utilisent un lecteur connecté.
  // `anon: true` force un appel sans connexion (pour vérifier le refus).
  const CATALOGUE = /^\/api\/(categories|courses|products|services|promotions|testimonials)(\/|\?|$)/;
  let reader;
  async function call(method, path, { token, json, form, anon } = {}) {
    if (!token && !anon && method === 'GET' && CATALOGUE.test(path)) token = reader ??= await login('lecteur');
    const res = await fetch(base + path, {
      method, body: form ?? (json ? JSON.stringify(json) : undefined),
      headers: { ...(json ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data };
  }
  const login = async (name) => {
    const r = await call('POST', '/api/auth/pi', { json: { accessToken: `tok_${name}_0123456789` } });
    if (r.status !== 200) throw new Error(`login ${name} ${r.status}`);
    return r.data.token;
  };
  /** Simule le parcours complet d'un paiement tel que le Pi SDK le déclenche. */
  async function pay(token, username, kind, id, { amountOverride } = {}) {
    const intent = await call('POST', '/api/payments/intent', { token, json: { kind, id } });
    if (intent.status >= 300) return { intent };
    const piId = mock.create({ username, amount: amountOverride ?? intent.data.amount, metadata: { paymentRef: intent.data.paymentRef } });
    const approve = await call('POST', '/api/payments/approve', { token, json: { piPaymentId: piId } });
    if (approve.status >= 300) return { intent, approve, piId };
    const txid = mock.sign(piId);
    const complete = await call('POST', '/api/payments/complete', { token, json: { piPaymentId: piId, txid } });
    return { intent, approve, complete, piId, txid };
  }
  const close = async () => { server.close(); mock.close(); await pool.end(); };
  return { call, login, pay, mock, pool, close, base };
}

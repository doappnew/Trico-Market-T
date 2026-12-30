import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from './helpers.js';

let t, mod, q;
const env = { TEST_RECEIVE_ENABLED: '1' };
const users = [];

// dépendances injectées : aucun réseau
function fakeDeps(over = {}) {
  const calls = { sent: 0, cancelled: [], completed: [] };
  const deps = {
    calls,
    seedValid: async () => true,
    walletAddress: async () => 'GAPP',
    piCreate: async ({ uid }) => ({ identifier: `P${Math.random().toString(36).slice(2, 10)}`, network: 'Pi Testnet', to_address: 'GDEST', from_address: 'GAPP', uid }),
    piGet: async () => ({ transaction: null }),
    piComplete: async (id, txid) => { calls.completed.push([id, txid]); },
    piCancel: async (id) => { calls.cancelled.push(id); },
    send: async () => { calls.sent++; return 'tx_ok'; },
    ...over,
  };
  return deps;
}
const svc = (deps, e = env) => mod.createTestReceive({ q, deps, env: e, appName: async () => 'App' });
const row = async (u) => (await q('SELECT * FROM test_receive_claims WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1', [u.id])).rows[0];

before(async () => {
  t = await boot(); q = (a, b) => t.pool.query(a, b); mod = await import('../src/modules/testReceive.js');
  for (let i = 0; i < 7; i++) users.push((await q('INSERT INTO users (pi_uid, username) VALUES ($1,$2) RETURNING *', [`uid_r${i}`, `r${i}`])).rows[0]);
});
after(async () => { await t.close(); });
beforeEach(async () => { await q('DELETE FROM test_receive_claims'); await q('UPDATE test_receive_settings SET open = true, max_slots = 5'); });

test('succès complet : envoi puis finalisation', async () => {
  const d = fakeDeps(); const s = svc(d);
  assert.deepEqual(await s.claim(users[0]), { status: 'complete' });
  const c = await row(users[0]);
  assert.equal(c.status, 'complete'); assert.equal(c.txid, 'tx_ok'); assert.equal(c.amount_pi, 0.1);
  assert.equal(d.calls.sent, 1); assert.equal(d.calls.completed.length, 1);
  assert.equal((await s.status(users[0].id)).remaining, 4);
});

test('place déjà prise : un seul envoi par compte', async () => {
  const d = fakeDeps(); const s = svc(d);
  await s.claim(users[0]);
  await assert.rejects(() => s.claim(users[0]), (e) => e.code === 'already');
  assert.equal(d.calls.sent, 1);
});

test('complet à 5 places', async () => {
  const d = fakeDeps(); const s = svc(d);
  for (let i = 0; i < 5; i++) await s.claim(users[i]);
  await assert.rejects(() => s.claim(users[5]), (e) => e.code === 'full');
  assert.equal((await s.status(users[5].id)).remaining, 0);
});

test('fermé par les réglages', async () => {
  await q('UPDATE test_receive_settings SET open = false');
  await assert.rejects(() => svc(fakeDeps()).claim(users[0]), (e) => e.code === 'closed');
});

test('fonction désactivée (variable absente, clé absente, seed invalide)', async () => {
  assert.equal(await svc(fakeDeps(), {}).enabled(), false);
  await assert.rejects(() => svc(fakeDeps(), {}).claim(users[0]), (e) => e.code === 'disabled');
  assert.equal(await svc(fakeDeps({ seedValid: async () => false })).enabled(), false);
  assert.equal(await svc(fakeDeps()).enabled(), true);
  assert.equal((await q('SELECT count(*)::int n FROM test_receive_claims')).rows[0].n, 0);
});

test('réseau non Testnet : annulé, refusé, place libérée', async () => {
  const d = fakeDeps({ piCreate: async () => ({ identifier: 'PMAIN', network: 'Pi Network', to_address: 'GDEST' }) });
  await assert.rejects(() => svc(d).claim(users[0]), (e) => e.code === 'not_testnet');
  assert.deepEqual(d.calls.cancelled, ['PMAIN']); assert.equal(d.calls.sent, 0);
  assert.equal((await row(users[0])).status, 'echoue');
  assert.equal((await svc(d).status(users[0].id)).remaining, 5);
});

test('échec sûr (portefeuille différent / rejet Horizon) : annulé, place libérée, réessai possible', async () => {
  const d1 = fakeDeps({ walletAddress: async () => 'GOTHER' });
  await assert.rejects(() => svc(d1).claim(users[0]), (e) => e.code === 'wallet_mismatch');
  assert.equal(d1.calls.sent, 0); assert.equal(d1.calls.cancelled.length, 1);
  const d2 = fakeDeps({ send: async () => { const e = new Error('rejected'); e.definite = true; throw e; } });
  await assert.rejects(() => svc(d2).claim(users[0]), (e) => e.code === 'send_failed');
  assert.equal((await row(users[0])).status, 'echoue');
  assert.deepEqual(await svc(fakeDeps()).claim(users[0]), { status: 'complete' }); // la place avait été libérée
});

test('résultat incertain : a_verifier, aucun renvoi, la place reste prise', async () => {
  let attempts = 0;
  const d = fakeDeps({ send: async () => { attempts++; throw new Error('timeout'); } });
  const s = svc(d);
  await assert.rejects(() => s.claim(users[0]), (e) => e.code === 'a_verifier');
  assert.equal((await row(users[0])).status, 'a_verifier');
  assert.equal(d.calls.cancelled.length, 0);
  await assert.rejects(() => s.claim(users[0]), (e) => e.code === 'already');
  await q(`UPDATE test_receive_claims SET updated_at = now() - interval '5 minutes'`);
  await s.recover(); // la reprise ne touche pas a_verifier
  assert.equal((await row(users[0])).status, 'a_verifier'); assert.equal(attempts, 1);
});

test('finalisation idempotente (already_completed = succès) et reprise des envois non finalisés', async () => {
  const d = fakeDeps({ piComplete: async () => { throw new Error('Pi a refusé (400 already_completed)'); } });
  assert.deepEqual(await svc(d).claim(users[0]), { status: 'complete' });
  // finalisation en échec -> « envoye », puis reprise
  await q('DELETE FROM test_receive_claims');
  let fail = true; const d2 = fakeDeps({ piComplete: async () => { if (fail) throw new Error('boom'); } });
  assert.deepEqual(await svc(d2).claim(users[1]), { status: 'envoye' });
  fail = false; await q(`UPDATE test_receive_claims SET updated_at = now() - interval '5 minutes'`);
  assert.equal(await svc(d2).recover(), 1);
  assert.equal((await row(users[1])).status, 'complete'); assert.equal(d2.calls.sent, 1);
});

test('reprise automatique : « envoi » avec/sans txid chez Pi, « reserve » annulé', async () => {
  const mk = async (u, status, pid) => (await q(`INSERT INTO test_receive_claims (user_id, pi_uid, amount_pi, status, payment_id, updated_at) VALUES ($1,$2,0.1,$3,$4, now() - interval '5 minutes') RETURNING id`, [u.id, u.pi_uid, status, pid])).rows[0];
  // une seule demande en cours est autorisée : on les traite une par une
  const d = fakeDeps({ piGet: async () => ({ transaction: { txid: 'tx_found' } }) });
  await mk(users[0], 'envoi', 'PA'); await svc(d).recover();
  assert.equal((await row(users[0])).status, 'complete'); assert.equal(d.calls.sent, 0);
  const d2 = fakeDeps({ piGet: async () => ({ transaction: null }) });
  await mk(users[1], 'envoi', 'PB'); await svc(d2).recover();
  assert.equal((await row(users[1])).status, 'a_verifier'); assert.equal(d2.calls.sent, 0);
  await mk(users[2], 'reserve', null); await svc(d2).recover();
  assert.equal((await row(users[2])).status, 'echoue');
});

test('un seul envoi à la fois ; plafond du montant ; pas de secret dans le journal', async () => {
  await q(`INSERT INTO test_receive_claims (user_id, pi_uid, amount_pi, status) VALUES ($1,$2,0.1,'envoi')`, [users[0].id, users[0].pi_uid]);
  await assert.rejects(() => svc(fakeDeps()).claim(users[1]), (e) => e.code === 'busy');
  assert.equal(mod.readAmount({ TEST_RECEIVE_AMOUNT: '50' }), 1);
  assert.equal(mod.readAmount({}), 0.1); assert.equal(mod.readAmount({ TEST_RECEIVE_AMOUNT: 'abc' }), 0.1);
  assert.equal(mod.PI_NETWORK, 'Pi Testnet');
  const ev = JSON.stringify((await q('SELECT * FROM test_receive_events')).rows);
  assert.ok(!/seed|secret|testkey/i.test(ev));
});

test('routes : connexion obligatoire, statut, fonction éteinte par défaut', async () => {
  assert.equal((await t.call('GET', '/api/test-receive/status', { anon: true })).status, 401);
  const alice = await t.login('alice');
  const r = await t.call('GET', '/api/test-receive/status', { token: alice });
  assert.equal(r.status, 200); assert.equal(r.data.enabled, false); assert.equal(r.data.remaining, 5);
  assert.equal((await t.call('POST', '/api/test-receive', { token: alice, json: {} })).status, 503);
});

// TEST DE RÉCEPTION : envoi de quelques Test-Pi (A2U) à des pionniers, sur Pi TESTNET uniquement.
// Module autonome : pour le retirer, supprimer ce fichier, la migration 003 et les 3 lignes qui le branchent
// (app.js, index.js, web Profile.tsx). Aucun secret n'est journalisé, renvoyé ni stocké.
import express from 'express';
import rateLimit from 'express-rate-limit';
import { q as dbq } from '../db/pool.js';
import { config } from '../config.js';
import { requireAuth } from '../lib/auth.js';
import { HttpError, wrap } from '../lib/http.js';
import * as pi from '../lib/pi.js';
import { getSettings } from './settings.js';

// Réseau FIXÉ EN DUR : aucun paramètre ne permet de viser Mainnet.
export const PI_NETWORK = 'Pi Testnet';
export const HORIZON_URL = 'https://api.testnet.minepi.com';
export const HARD_MAX_AMOUNT = 1;

export function readAmount(env = process.env) {
  const n = Number(env.TEST_RECEIVE_AMOUNT);
  const v = Number.isFinite(n) && n > 0 ? n : 0.1;
  return Math.min(Math.round(v * 1e7) / 1e7, HARD_MAX_AMOUNT);
}

/** Opérations réseau réelles (chargées à la demande) : Pi Platform API + Horizon Testnet. */
export function realDeps(env = process.env) {
  const seed = env.WALLET_PRIVATE_SEED || '';
  let sdk;
  const load = async () => (sdk ||= await import('@stellar/stellar-sdk'));
  return {
    piCreate: async ({ amount, memo, metadata, uid }) => {
      const res = await fetch(`${config.piApiBase}/v2/payments`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Key ${config.piApiKey}` },
        body: JSON.stringify({ payment: { amount, memo, metadata, uid } }), signal: AbortSignal.timeout(15000),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) { console.error(`test-receive: création A2U ${res.status} ${json?.error || ''}`); throw new HttpError(502, 'Pi a refusé la création du paiement.', json?.error || 'pi_error'); }
      return json;
    },
    piGet: pi.piGetPayment, piComplete: pi.piComplete, piCancel: pi.piCancel,
    seedValid: async () => { if (!seed) return false; try { const { StrKey } = await load(); return StrKey.isValidEd25519SecretSeed(seed); } catch { return false; } },
    walletAddress: async () => { const { Keypair } = await load(); return Keypair.fromSecret(seed).publicKey(); },
    /** Retourne le txid. Lève { definite:true } si Horizon a rejeté la transaction (rien n'est parti). */
    send: async ({ to, amount, memo }) => {
      const S = await load();
      const kp = S.Keypair.fromSecret(seed);
      const server = new S.Horizon.Server(HORIZON_URL);
      let tx;
      try {
        const account = await server.loadAccount(kp.publicKey());
        const fee = await server.fetchBaseFee();
        tx = new S.TransactionBuilder(account, { fee: String(fee), networkPassphrase: PI_NETWORK })
          .addOperation(S.Operation.payment({ destination: to, asset: S.Asset.native(), amount: Number(amount).toFixed(7) }))
          .addMemo(S.Memo.text(memo)).setTimeout(180).build();
        tx.sign(kp);
      } catch { const e = new Error('prepare'); e.definite = true; throw e; }
      try {
        const r = await server.submitTransaction(tx);
        return r.hash;
      } catch (err) {
        if (err?.response?.data?.extras?.result_codes) { const e = new Error('rejected'); e.definite = true; throw e; }
        throw err; // résultat incertain (délai dépassé, réponse perdue…)
      }
    },
  };
}

export function createTestReceive({ q = dbq, deps = realDeps(), env = process.env, appName = async () => (await getSettings()).appName, now = () => Date.now() } = {}) {
  const amount = readAmount(env);
  const log = (claimId, step, code = null) => q('INSERT INTO test_receive_events (claim_id, step, error_code) VALUES ($1,$2,$3)', [claimId, step, code]).catch(() => {});
  const setStatus = async (id, status, extra = {}) => {
    await q(`UPDATE test_receive_claims SET status = $2, txid = COALESCE($3, txid), error_code = $4, payment_id = COALESCE($5, payment_id), updated_at = now() WHERE id = $1`,
      [id, status, extra.txid ?? null, extra.code ?? null, extra.paymentId ?? null]);
    await log(id, status, extra.code);
  };

  async function enabled() {
    if (env.TEST_RECEIVE_ENABLED !== '1' || !config.piApiKey || config.piNetwork === 'mainnet') return false;
    return deps.seedValid();
  }

  async function status(userId) {
    const on = await enabled();
    const { rows: [s] } = await q('SELECT open, max_slots FROM test_receive_settings WHERE id = 1');
    const { rows: [c] } = await q(`SELECT count(*)::int AS n FROM test_receive_claims WHERE status <> 'echoue'`);
    const { rows: [mine] } = await q(`SELECT status, amount_pi, error_code FROM test_receive_claims WHERE user_id = $1 AND status <> 'echoue'`, [userId]);
    return { enabled: on, open: !!s?.open, remaining: Math.max(0, (s?.max_slots ?? 5) - c.n), maxSlots: s?.max_slots ?? 5, amount, mine: mine ? { status: mine.status, amountPi: mine.amount_pi } : null };
  }

  async function failSafe(claim, paymentId, code) {
    if (paymentId) await deps.piCancel(paymentId).catch(() => {});
    await setStatus(claim, 'echoue', { code });
  }

  async function finalize(claim, paymentId, txid) {
    let last;
    for (let i = 0; i < 2; i++) {
      try { await deps.piComplete(paymentId, txid); last = null; break; } catch (e) { last = e; if (/already_completed/.test(e.message || '')) { last = null; break; } }
    }
    if (last) { await setStatus(claim, 'envoye', { txid, code: 'complete_failed' }); return false; } // sera repris
    await setStatus(claim, 'complete', { txid });
    return true;
  }

  async function claim(user) {
    if (!(await enabled())) throw new HttpError(503, 'Le test de réception est désactivé.', 'disabled');
    let id;
    try {
      ({ rows: [{ reserve_test_receive: id }] } = await q('SELECT reserve_test_receive($1,$2,$3)', [user.id, user.pi_uid, amount]));
    } catch (e) {
      const m = { closed: 'Le test de réception est fermé.', already: 'Vous avez déjà reçu vos Test-Pi.', full: 'Les 5 places sont prises.', busy: 'Un envoi est en cours, réessayez dans un instant.' }[e.message];
      if (m) throw new HttpError(409, m, e.message);
      throw e;
    }
    let payment;
    try {
      payment = await deps.piCreate({ amount, memo: `Test de reception ${await appName()}`.slice(0, 140), metadata: { type: 'test_receive', claimId: id }, uid: user.pi_uid });
    } catch (e) { await failSafe(id, null, 'create_failed'); throw new HttpError(502, 'Création du paiement impossible.', 'create_failed'); }
    const pid = payment?.identifier;
    await q('UPDATE test_receive_claims SET payment_id = $2 WHERE id = $1', [id, pid]);
    if (payment?.network !== PI_NETWORK || !payment?.to_address) {
      await failSafe(id, pid, payment?.network !== PI_NETWORK ? 'not_testnet' : 'no_destination');
      throw new HttpError(409, 'Paiement refusé : réseau non Testnet.', 'not_testnet');
    }
    await setStatus(id, 'envoi');
    let txid;
    try {
      const wallet = await deps.walletAddress();
      if (payment.from_address && payment.from_address !== wallet) { await failSafe(id, pid, 'wallet_mismatch'); throw new HttpError(409, 'Le portefeuille ne correspond pas.', 'wallet_mismatch'); }
      txid = await deps.send({ to: payment.to_address, amount, memo: pid });
    } catch (e) {
      if (e instanceof HttpError) throw e;
      if (e.definite) { await failSafe(id, pid, 'send_failed'); throw new HttpError(502, 'Envoi impossible, aucune place consommée.', 'send_failed'); }
      await setStatus(id, 'a_verifier', { code: 'uncertain' }); // JAMAIS de renvoi automatique
      throw new HttpError(502, 'Résultat incertain : vérification manuelle par l\'administrateur.', 'a_verifier');
    }
    await setStatus(id, 'envoye', { txid });
    const done = await finalize(id, pid, txid);
    return { status: done ? 'complete' : 'envoye' };
  }

  /** Reprise des demandes bloquées depuis plus d'une minute. */
  async function recover() {
    const { rows } = await q(`SELECT id, status, payment_id, txid FROM test_receive_claims WHERE status IN ('reserve','envoi','envoye') AND updated_at < now() - interval '1 minute'`);
    for (const c of rows) {
      try {
        if (c.status === 'envoye' && c.txid) await finalize(c.id, c.payment_id, c.txid);
        else if (c.status === 'envoi') {
          const p = c.payment_id ? await deps.piGet(c.payment_id) : null;
          const txid = p?.transaction?.txid;
          if (txid) { await setStatus(c.id, 'envoye', { txid }); await finalize(c.id, c.payment_id, txid); }
          else await setStatus(c.id, 'a_verifier', { code: 'recover_no_txid' });
        } else if (c.status === 'reserve') await failSafe(c.id, c.payment_id, 'recover_reserve');
      } catch (e) { await log(c.id, 'recover_error', 'recover_failed'); }
    }
    return rows.length;
  }

  return { enabled, status, claim, recover, amount };
}

export function testReceiveRouter(svc = createTestReceive()) {
  const r = express.Router();
  r.use(rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: true, legacyHeaders: false }));
  r.use(requireAuth);
  r.get('/status', wrap(async (req, res) => res.json(await svc.status(req.user.id))));
  r.post('/', wrap(async (req, res) => res.json(await svc.claim(req.user))));
  return r;
}

export function startTestReceiveRecovery(svc = createTestReceive()) {
  const t = setInterval(() => svc.recover().catch(() => console.error('test-receive: reprise en erreur')), 60_000);
  t.unref();
  return t;
}

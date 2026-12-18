import { config } from '../config.js';
import { HttpError } from './http.js';

async function call(path, { method = 'GET', headers = {}, body } = {}) {
  let res;
  try {
    res = await fetch(`${config.piApiBase}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
  } catch (e) {
    console.error(`payments: API Pi ${method} ${path.replace(/\/[0-9a-zA-Z_-]{12,}/g, '/{id}')} injoignable`);
    throw new HttpError(502, 'Pi Network est injoignable, réessayez.', 'pi_unreachable');
  }
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* ignore */ }
  if (!res.ok) {
    // on journalise statut + code d'erreur, jamais de clé ni de jeton
    console.error(`payments: API Pi ${method} ${path.replace(/\/[0-9a-zA-Z_-]{12,}/g, '/{id}')} ${res.status} ${json?.error || ''}`);
    throw new HttpError(res.status === 401 ? 502 : 502, `Pi Network a refusé la requête (${res.status}${json?.error ? ` ${json.error}` : ''}).`, 'pi_error');
  }
  return json;
}

const key = () => {
  if (!config.piApiKey) throw new HttpError(503, 'PI_API_KEY n\'est pas configurée sur le serveur.', 'pi_not_configured');
  return { Authorization: `Key ${config.piApiKey}` };
};

/** Vérifie un accessToken utilisateur : retourne { uid, username }. */
export async function piMe(accessToken) {
  try {
    return await call('/v2/me', { headers: { Authorization: `Bearer ${accessToken}` } });
  } catch (e) {
    if (e.code === 'pi_error') throw new HttpError(401, 'Identité Pi non vérifiable.', 'auth');
    throw e;
  }
}
export const piGetPayment = (id) => call(`/v2/payments/${encodeURIComponent(id)}`, { headers: key() });
export const piApprove = (id) => call(`/v2/payments/${encodeURIComponent(id)}/approve`, { method: 'POST', headers: key() });
export const piComplete = (id, txid) => call(`/v2/payments/${encodeURIComponent(id)}/complete`, { method: 'POST', headers: key(), body: { txid } });
export const piCancel = (id) => call(`/v2/payments/${encodeURIComponent(id)}/cancel`, { method: 'POST', headers: key() });

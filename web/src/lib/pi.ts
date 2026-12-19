import { api } from './api';

declare global { interface Window { Pi?: any } }

export const hasPi = () => typeof window !== 'undefined' && !!window.Pi;
/** Vrai seulement dans le Pi Browser (le script du SDK se charge aussi dans Chrome, où la connexion ne répond jamais). */
export const inPiBrowser = () => typeof navigator !== 'undefined' && /PiBrowser/i.test(navigator.userAgent) && hasPi();

let inited = false;
function init() {
  if (inited || !hasPi()) return;
  const sandbox = import.meta.env.VITE_PI_SANDBOX === 'true';
  window.Pi.init(sandbox ? { version: '2.0', sandbox: true } : { version: '2.0' });
  inited = true;
}

/** Paiements restés incomplets, signalés par le SDK pendant authenticate() ; traités une fois la session créée. */
const pendingIncomplete: any[] = [];
export const flushIncompletePayments = async () => {
  const list = pendingIncomplete.splice(0);
  for (const payment of list) {
    try { await api.post('/payments/incomplete', { payment }); } catch { /* sera retenté à la prochaine connexion */ }
  }
  return list.length;
};

/** Ouvre la fenêtre d'autorisation Pi et renvoie l'accessToken (à vérifier côté serveur). */
export async function piAuthenticate(): Promise<string> {
  if (!hasPi()) throw new Error('Ouvrez cette application dans le Pi Browser pour vous connecter.');
  init();
  const auth: any = await Promise.race([
    window.Pi.authenticate(['username', 'payments'], (payment: any) => { pendingIncomplete.push(payment); }),
    new Promise((_, reject) => setTimeout(() => reject(new Error('La connexion Pi ne répond pas. Ouvrez l\'application dans le Pi Browser et réessayez.')), 60_000)),
  ]);
  return auth.accessToken;
}

export type PayResult = 'completed' | 'cancelled';

/** Parcours complet d'un paiement : le serveur fixe le montant, approuve et finalise. */
export async function payWithPi(kind: 'order' | 'enrollment' | 'quote_fee', id: string): Promise<PayResult> {
  if (!hasPi()) throw new Error('Le paiement en π n\'est possible que dans le Pi Browser.');
  init();
  const intent = await api.post('/payments/intent', { kind, id });
  return new Promise<PayResult>((resolve, reject) => {
    const fail = (e: any) => reject(e instanceof Error ? e : new Error(String(e)));
    window.Pi.createPayment(
      { amount: intent.amount, memo: intent.memo, metadata: { paymentRef: intent.paymentRef } },
      {
        onReadyForServerApproval: (piPaymentId: string) => {
          api.post('/payments/approve', { piPaymentId }).catch(fail);
        },
        onReadyForServerCompletion: (piPaymentId: string, txid: string) => {
          api.post('/payments/complete', { piPaymentId, txid }).then(() => resolve('completed')).catch(fail);
        },
        onCancel: (piPaymentId: string) => {
          api.post('/payments/cancel', { paymentRef: intent.paymentRef, piPaymentId }).catch(() => {});
          resolve('cancelled');
        },
        onError: (error: Error, payment?: any) => {
          api.post('/payments/cancel', { paymentRef: intent.paymentRef, piPaymentId: payment?.identifier, failed: true, error: String(error?.message || error).slice(0, 190) }).catch(() => {});
          fail(error);
        },
      },
    );
  });
}

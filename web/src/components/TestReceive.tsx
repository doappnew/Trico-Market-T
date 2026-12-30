// TEST DE RÉCEPTION (Pi Testnet) : bloc du Profil. Retrait : supprimer ce fichier et son usage dans Profile.tsx.
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../state/app';

type St = { enabled: boolean; open: boolean; remaining: number; maxSlots: number; amount: number; mine: { status: string; amountPi: number } | null };
const LABEL: Record<string, string> = {
  reserve: 'Réservé…', envoi: 'Envoi en cours…', envoye: 'Envoyé, finalisation en cours…',
  complete: 'Reçu ✓', a_verifier: 'En vérification par l\'administrateur',
};

export function TestReceive() {
  const { toast } = useApp();
  const [st, setSt] = useState<St | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => api.get('/test-receive/status').then(setSt).catch(() => setSt(null));
  useEffect(() => { load(); }, []);
  if (!st || !st.enabled) return null; // fonction éteinte : rien n'est affiché
  const go = async () => {
    setBusy(true);
    try { await api.post('/test-receive', {}); toast('Test-Pi envoyés. Vérifiez votre portefeuille Testnet.'); } catch (e: any) { toast(e.message, 'error'); } finally { setBusy(false); load(); }
  };
  return (
    <div className="card space-y-3 p-5">
      <h2 className="font-display text-lg">Test de réception</h2>
      <p className="text-sm text-bark-500">L'application vous envoie {st.amount} Test-Pi (Pi Testnet) pour vérifier la réception. Ce n'est pas un paiement de votre part.</p>
      <p className="text-sm">Places restantes : <b>{st.remaining}</b> sur {st.maxSlots}</p>
      {st.mine
        ? <p className="rounded-xl bg-linen-100 p-3 text-sm">Votre demande : <b>{LABEL[st.mine.status] || st.mine.status}</b></p>
        : <button className="btn btn-primary w-full" disabled={busy || !st.open || st.remaining <= 0} onClick={go}>{busy ? 'Envoi…' : st.open && st.remaining > 0 ? 'Recevoir mes Test-Pi' : 'Complet ou fermé'}</button>}
    </div>
  );
}

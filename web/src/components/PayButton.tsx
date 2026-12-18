import { useState } from 'react';
import { payWithPi, hasPi } from '../lib/pi';
import { useApp } from '../state/app';
import { fmtPi } from '../lib/format';

export default function PayButton({ kind, id, amount, label, onPaid }: { kind: 'order' | 'enrollment' | 'quote_fee'; id: string; amount: number; label?: string; onPaid: () => void }) {
  const { toast, refreshUnread } = useApp();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const r = await payWithPi(kind, id);
      if (r === 'completed') { toast('Paiement confirmé. Merci !'); refreshUnread(); onPaid(); }
      else toast('Paiement annulé.', 'error');
    } catch (e: any) { toast(e?.message || 'Le paiement a échoué.', 'error'); onPaid(); } finally { setBusy(false); }
  };
  return (
    <div>
      <button className="btn btn-primary w-full" disabled={busy} onClick={go}>{busy ? 'Paiement en cours…' : `${label || 'Payer'} ${fmtPi(amount)}`}</button>
      {!hasPi() && <p className="mt-2 text-xs text-bark-500">Le paiement en π s'effectue dans le Pi Browser.</p>}
    </div>
  );
}

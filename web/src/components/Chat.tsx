import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { useApi } from '../lib/useApi';
import { useApp } from '../state/app';
import { fmtDateTime } from '../lib/format';

/** Échanges client ⇄ atelier, rattachés à un devis ou à une commande. */
export default function Chat({ quoteId, orderId }: { quoteId?: string; orderId?: string }) {
  const { user, toast } = useApp();
  const qs = quoteId ? `quoteId=${quoteId}` : `orderId=${orderId}`;
  const msgs = useApi<any[]>(`/messages?${qs}`);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [msgs.data?.length]);
  useEffect(() => { const t = setInterval(msgs.reload, 20000); return () => clearInterval(t); /* eslint-disable-next-line */ }, [qs]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try { await api.post('/messages', { ...(quoteId ? { quoteId } : { orderId }), body: text.trim() }); setText(''); msgs.reload(); }
    catch (err: any) { toast(err.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <div className="card p-4">
      <h3 className="font-display text-lg">Échanges avec l'atelier</h3>
      <div className="my-3 max-h-80 space-y-2 overflow-y-auto">
        {!msgs.data?.length && <p className="text-sm text-bark-500">Aucun message pour le moment.</p>}
        {msgs.data?.map((m) => {
          const mine = m.senderId === user?.id;
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm ${mine ? 'bg-indigo-800 text-linen-50' : 'bg-linen-200 text-bark-900'}`}>
                <p className="whitespace-pre-line break-words">{m.body}</p>
                <p className={`mt-1 text-[10px] ${mine ? 'text-linen-300' : 'text-bark-500'}`}>{mine ? 'Vous' : m.senderRole === 'admin' ? 'Atelier' : m.senderName} · {fmtDateTime(m.createdAt)}</p>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <form onSubmit={send} className="flex gap-2">
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder="Votre message…" aria-label="Message" />
        <button className="btn btn-dark" disabled={busy || !text.trim()}>Envoyer</button>
      </form>
    </div>
  );
}

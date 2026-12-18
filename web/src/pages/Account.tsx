import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useApp } from '../state/app';
import { useApi } from '../lib/useApi';
import { api } from '../lib/api';
import { ENROLL_STATUS, ORDER_STATUS, PAY_STATUS, QUOTE_STATUS, fmtDate, fmtPi } from '../lib/format';
import { Badge, Empty, ErrorBox, Field, Img, Modal, PageHead, Price, Spinner, Tabs } from '../components/ui';
import PayButton from '../components/PayButton';
import Chat from '../components/Chat';

const PRODUCT_STEPS: [string, string][] = [['pending_payment', 'Paiement'], ['confirmed', 'Confirmée'], ['in_production', 'Préparation'], ['ready', 'Prête'], ['shipped', 'Livraison'], ['completed', 'Livrée']];
const SERVICE_STEPS: [string, string][] = [['pending_payment', 'Paiement'], ['confirmed', 'Confirmée'], ['in_production', 'Réalisation'], ['ready', 'Terminée']];

function Steps({ status, service }: { status: string; service?: boolean }) {
  if (status === 'cancelled') return <Badge status="cancelled" map={ORDER_STATUS} />;
  const steps = service ? SERVICE_STEPS : PRODUCT_STEPS;
  const key = service && ['shipped', 'completed'].includes(status) ? 'ready' : status;
  const cur = steps.findIndex(([k]) => k === key);
  const done = status === 'completed';
  return (
    <ol className="flex items-center gap-1" aria-label="Avancement">
      {steps.map(([k, l], i) => (
        <li key={k} className="flex flex-1 flex-col items-center gap-1 text-center">
          <span className={`h-2 w-full rounded-full ${i <= cur || done ? 'bg-moss-500' : 'bg-linen-300'}`} />
          <span className={`text-[10px] font-medium ${i === cur ? 'text-indigo-800' : 'text-bark-500'}`}>{l}</span>
        </li>
      ))}
    </ol>
  );
}

const amountDue = (o: { status: string; paidPi: number; totalPi: number; depositPi: number }) => {
  if (o.paidPi === 0 && o.status === 'pending_payment') return o.depositPi;
  if (['confirmed', 'in_production', 'ready'].includes(o.status) && o.totalPi - o.paidPi > 1e-9) return Math.round((o.totalPi - o.paidPi) * 1e7) / 1e7;
  return 0;
};

export function Activities() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') || 'enrollments';
  const { toast } = useApp();
  const enr = useApi<any[]>('/enrollments/mine');
  const ord = useApi<any[]>('/orders/mine');
  const quo = useApi<any[]>('/quotes/mine');
  const pay = useApi<any[]>('/payments/mine');
  const fav = useApi<any[]>('/favorites');
  const cancelEnroll = async (id: string) => { try { await api.post(`/enrollments/${id}/cancel`); enr.reload(); } catch (e: any) { toast(e.message, 'error'); } };

  const history = [
    ...(enr.data || []).map((e) => ({ at: e.createdAt, text: `Inscription : ${e.courseTitle}`, to: '?tab=enrollments' })),
    ...(ord.data || []).map((o) => ({ at: o.createdAt, text: `Commande n°${o.number}`, to: o.quoteId ? `/quotes/${o.quoteId}` : `/orders/${o.id}` })),
    ...(quo.data || []).map((q) => ({ at: q.createdAt, text: `Demande de devis : ${q.serviceTitle}`, to: `/quotes/${q.id}` })),
    ...(pay.data || []).map((p) => ({ at: p.createdAt, text: `Paiement ${fmtPi(p.amountPi)} (${PAY_STATUS[p.status]?.[0] || p.status})`, to: '?tab=payments' })),
  ].sort((a, b) => +new Date(b.at) - +new Date(a.at));

  return (
    <>
      <PageHead title="Mes activités" />
      <div className="container-x space-y-4 pb-10">
        <Tabs value={tab} onChange={(v) => setSp({ tab: v })} tabs={[['enrollments', 'Inscriptions'], ['orders', 'Commandes'], ['quotes', 'Devis'], ['payments', 'Paiements'], ['favorites', 'Favoris'], ['history', 'Historique']]} />

        {tab === 'enrollments' && (enr.loading ? <Spinner /> : !enr.data?.length ? <Empty title="Aucune inscription" action={<Link to="/learn" className="btn btn-primary">Voir les formations</Link>} /> : (
          <div className="space-y-3">{enr.data.map((e) => (
            <div key={e.id} className="card flex gap-3 p-3">
              <Img src={e.courseImages?.[0]} seed={e.courseTitle} className="h-20 w-20 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2"><Link to={`/learn/${e.courseSlug}`} className="font-display text-lg leading-tight">{e.courseTitle}</Link><Badge status={e.status} map={ENROLL_STATUS} /></div>
                <p className="text-sm text-bark-500">Demandée le {fmtDate(e.createdAt)} · <Price value={e.amountPi} className="text-sm" /></p>
                {e.status === 'pending_payment' && <div className="flex flex-col gap-2 sm:flex-row"><div className="sm:w-64"><PayButton kind="enrollment" id={e.id} amount={e.amountPi} onPaid={enr.reload} /></div><button className="btn btn-ghost btn-sm" onClick={() => cancelEnroll(e.id)}>Annuler</button></div>}
                {e.status === 'pending' && <button className="btn btn-ghost btn-sm" onClick={() => cancelEnroll(e.id)}>Annuler ma demande</button>}
              </div>
            </div>
          ))}</div>
        ))}

        {tab === 'orders' && (ord.loading ? <Spinner /> : !ord.data?.length ? <Empty title="Aucune commande" action={<Link to="/shop" className="btn btn-primary">Voir la boutique</Link>} /> : (
          <div className="space-y-3">{ord.data.map((o) => (
            <Link key={o.id} to={o.quoteId ? `/quotes/${o.quoteId}` : `/orders/${o.id}`} className="card block p-4 transition hover:-translate-y-0.5">
              <div className="flex items-center justify-between gap-2"><p className="font-display text-lg">Commande n°{o.number}</p><Badge status={o.status} map={ORDER_STATUS} /></div>
              <p className="mt-1 line-clamp-1 text-sm text-bark-500">{o.summary || o.serviceTitle}</p>
              <p className="mt-2 text-sm">Total {fmtPi(o.totalPi)} · payé {fmtPi(o.paidPi)} · {fmtDate(o.createdAt)}</p>
            </Link>
          ))}</div>
        ))}

        {tab === 'quotes' && (quo.loading ? <Spinner /> : !quo.data?.length ? <Empty title="Aucune demande de devis" action={<Link to="/quote" className="btn btn-primary">Demander un devis</Link>} /> : (
          <div className="space-y-3">{quo.data.map((q) => (
            <Link key={q.id} to={`/quotes/${q.id}`} className="card block p-4 transition hover:-translate-y-0.5">
              <div className="flex items-center justify-between gap-2"><p className="font-display text-lg">{q.serviceTitle}</p><Badge status={q.status} map={QUOTE_STATUS} /></div>
              <p className="mt-1 text-sm text-bark-500">{fmtDate(q.createdAt)}{q.pricePi ? ` · proposition ${fmtPi(q.pricePi)}` : ''}</p>
              {q.status === 'quote_sent' && <p className="mt-2 text-sm font-semibold text-madder-500">Une proposition vous attend →</p>}
            </Link>
          ))}</div>
        ))}

        {tab === 'payments' && (pay.loading ? <Spinner /> : !pay.data?.length ? <Empty title="Aucun paiement" /> : (
          <div className="card divide-y divide-linen-200">{pay.data.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0"><p className="truncate font-medium">{p.memo || (p.kind === 'order' ? 'Commande' : 'Formation')}</p><p className="text-xs text-bark-500">{fmtDate(p.createdAt)}{p.txid ? ` · tx ${p.txid.slice(0, 10)}…` : ''}</p></div>
              <div className="text-right"><p className="font-display font-semibold">{fmtPi(p.amountPi)}</p><Badge status={p.status} map={PAY_STATUS} /></div>
            </div>
          ))}</div>
        ))}

        {tab === 'favorites' && (fav.loading ? <Spinner /> : !fav.data?.length ? <Empty title="Aucun favori" hint="Touchez ♡ sur une fiche produit pour l'ajouter ici." /> : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{fav.data.map((p) => (
            <Link key={p.id} to={`/shop/${p.slug}`} className="card overflow-hidden"><Img src={p.images?.[0]} seed={p.name} className="aspect-square" /><div className="p-3"><p className="line-clamp-2 text-sm font-medium">{p.name}</p><Price value={p.pricePi} className="text-sm" /></div></Link>
          ))}</div>
        ))}

        {tab === 'history' && (!history.length ? <Empty title="Rien pour l'instant" /> : (
          <ul className="card divide-y divide-linen-200">{history.map((h, i) => (
            <li key={i}><Link to={h.to.startsWith('?') ? `/activities${h.to}` : h.to} className="flex items-center justify-between gap-3 p-4 hover:bg-linen-100"><span className="text-sm">{h.text}</span><span className="shrink-0 text-xs text-bark-500">{fmtDate(h.at)}</span></Link></li>
          ))}</ul>
        ))}
      </div>
    </>
  );
}

function DeliveryCard({ d }: { d: any }) {
  return (
    <div className="card space-y-1 p-5 text-sm">
      <h2 className="font-display text-lg">Livraison</h2>
      <p className="font-medium">{d.name} · {d.phone}</p>
      <p>{[d.address, d.district, d.commune, d.department].filter(Boolean).join(', ')}</p>
      {d.landmark && <p className="text-bark-500">Repère : {d.landmark}</p>}
      {d.lat != null && <a className="font-semibold text-madder-500" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${d.lat},${d.lng}`}>Voir la position sur la carte →</a>}
    </div>
  );
}

export function OrderDetail() {
  const { id } = useParams();
  const { toast } = useApp();
  const nav = useNavigate();
  const o = useApi<any>(`/orders/${id}`);
  if (o.loading) return <Spinner />;
  if (o.error || !o.data) return <div className="container-x py-10"><ErrorBox message={o.error || 'Commande introuvable'} /></div>;
  const d = o.data;
  const due = amountDue(d);
  const cancel = async () => { try { await api.post(`/orders/${d.id}/cancel`); toast('Commande annulée.'); o.reload(); } catch (e: any) { toast(e.message, 'error'); } };
  return (
    <>
      <PageHead title={`Commande n°${d.number}`} back={{ to: '/activities?tab=orders', label: 'Mes commandes' }} />
      <div className="container-x grid gap-5 pb-10 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <div className="card space-y-4 p-5"><div className="flex items-center justify-between"><span className="text-sm text-bark-500">{fmtDate(d.createdAt)}</span><Badge status={d.status} map={ORDER_STATUS} /></div><Steps status={d.status} /></div>
          {d.delivery && <DeliveryCard d={d.delivery} />}
          <div className="card divide-y divide-linen-200">
            {d.items.map((i: any) => (
              <div key={i.id} className="flex items-center justify-between gap-3 p-4"><div><p className="font-medium">{i.name}</p><p className="text-xs text-bark-500">{i.qty} × {fmtPi(i.unitPricePi)}{i.availability === 'made_to_order' ? ' · sur commande' : ''}</p></div><p className="font-display font-semibold">{fmtPi(i.qty * i.unitPricePi)}</p></div>
            ))}
            <div className="flex items-center justify-between p-4 font-semibold"><span>Total</span><Price value={d.totalPi} /></div>
          </div>
          <Chat orderId={d.id} />
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="card space-y-3 p-5">
            <div className="flex justify-between text-sm"><span className="text-bark-500">Payé</span><b>{fmtPi(d.paidPi)}</b></div>
            {due > 0 ? <PayButton kind="order" id={d.id} amount={due} onPaid={o.reload} label={d.paidPi > 0 ? 'Payer le solde' : 'Payer'} /> : d.status !== 'cancelled' && <p className="text-sm text-moss-600">✓ Paiement complet reçu.</p>}
            {d.status === 'pending_payment' && <button className="btn btn-ghost w-full" onClick={cancel}>Annuler la commande</button>}
          </div>
          {!!d.payments.length && <div className="card divide-y divide-linen-200">{d.payments.map((p: any) => <div key={p.id} className="flex items-center justify-between p-3 text-sm"><span>{fmtDate(p.createdAt)} · {fmtPi(p.amountPi)}</span><Badge status={p.status} map={PAY_STATUS} /></div>)}</div>}
        </aside>
      </div>
    </>
  );
}

export function QuoteDetail() {
  const { id } = useParams();
  const { toast } = useApp();
  const q = useApi<any>(`/quotes/${id}`);
  const [modal, setModal] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  if (q.loading) return <Spinner />;
  if (q.error || !q.data) return <div className="container-x py-10"><ErrorBox message={q.error || 'Demande introuvable'} /></div>;
  const d = q.data;
  const respond = async (action: 'accept' | 'refuse' | 'revise', message = '') => {
    setBusy(true);
    try { await api.post(`/quotes/${d.id}/respond`, { action, message }); setModal(false); setMsg(''); q.reload(); toast(action === 'accept' ? 'Devis accepté : vous pouvez payer.' : action === 'refuse' ? 'Devis refusé.' : 'Demande de modification envoyée.'); }
    catch (e: any) { toast(e.message, 'error'); } finally { setBusy(false); }
  };
  const cancel = async () => { try { await api.post(`/quotes/${d.id}/cancel`); q.reload(); } catch (e: any) { toast(e.message, 'error'); } };
  const order = d.orderId ? { status: d.orderStatus, paidPi: d.orderPaid, totalPi: d.orderTotal, depositPi: d.orderDeposit } : null;
  const due = order ? amountDue(order) : 0;
  return (
    <>
      <PageHead title={d.serviceTitle} back={{ to: '/activities?tab=quotes', label: 'Mes devis' }}><Badge status={d.status} map={QUOTE_STATUS} /></PageHead>
      <div className="container-x grid gap-5 pb-10 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          {d.status === 'quote_sent' && (
            <div className="card border-2 border-ochre-400 p-5">
              <p className="eyebrow">Proposition de l'atelier</p>
              <div className="mt-2 flex items-end justify-between"><Price value={d.pricePi} className="text-3xl" /><p className="text-sm text-bark-500">Délai : {d.leadTimeDays} jours</p></div>
              {d.depositPercent < 100 && <p className="mt-1 text-sm">Acompte à la commande : <b>{d.depositPercent} %</b> ({fmtPi(Math.round(d.pricePi * d.depositPercent) / 100)}), solde ensuite.</p>}
              {d.conditions && <p className="mt-3 whitespace-pre-line rounded-xl bg-linen-100 p-3 text-sm">{d.conditions}</p>}
              <div className="mt-4 grid gap-2 sm:grid-cols-3">
                <button className="btn btn-primary" disabled={busy} onClick={() => respond('accept')}>Accepter</button>
                <button className="btn btn-ghost" disabled={busy} onClick={() => setModal(true)}>Demander une modification</button>
                <button className="btn btn-danger" disabled={busy} onClick={() => respond('refuse')}>Refuser</button>
              </div>
            </div>
          )}
          {d.status === 'pending_fee' && (
            <div className="card border-2 border-ochre-400 space-y-3 p-5">
              <p className="eyebrow">Dernière étape</p>
              <h2 className="font-display text-lg">Réglez les frais de demande de devis</h2>
              <p className="text-sm text-bark-700">Votre demande est enregistrée mais pas encore transmise à l'atelier. Les frais de demande ({fmtPi(d.feePi)}) permettent à l'atelier d'étudier votre projet et de vous répondre avec un devis chiffré.</p>
              <PayButton kind="quote_fee" id={d.id} amount={d.feePi} label="Payer les frais" onPaid={q.reload} />
            </div>
          )}
          {order && (
            <div className="card space-y-4 p-5">
              <div className="flex items-center justify-between"><h2 className="font-display text-lg">Votre prestation</h2><Badge status={order.status} map={ORDER_STATUS} /></div>
              <Steps status={order.status} service />
              {d.scheduledFor && <p className="rounded-xl bg-moss-500/10 p-3 text-sm text-moss-600">📅 Prestation programmée le <b>{fmtDate(d.scheduledFor)}</b>{d.scheduleNote ? ` · ${d.scheduleNote}` : ''}</p>}
              <div className="flex justify-between text-sm"><span className="text-bark-500">Total {fmtPi(order.totalPi)}</span><span>Payé <b>{fmtPi(order.paidPi)}</b></span></div>
              {due > 0 && <PayButton kind="order" id={d.orderId} amount={due} onPaid={q.reload} label={order.paidPi > 0 ? 'Payer le solde' : order.depositPi < order.totalPi ? 'Payer l\'acompte' : 'Payer'} />}
              {order.status === 'pending_payment' && <button className="btn btn-ghost w-full" onClick={async () => { try { await api.post(`/orders/${d.orderId}/cancel`); q.reload(); } catch (e: any) { toast(e.message, 'error'); } }}>Annuler la commande</button>}
            </div>
          )}
          <div className="card space-y-3 p-5">
            <h2 className="font-display text-lg">Votre demande</h2>
            <p className="whitespace-pre-line">{d.description}</p>
            <dl className="grid grid-cols-2 gap-y-1 text-sm">
              <dt className="text-bark-500">Quantité</dt><dd>{d.quantity}</dd>
              {d.dimensions && <><dt className="text-bark-500">Dimensions</dt><dd>{d.dimensions}</dd></>}
              {d.colors && <><dt className="text-bark-500">Couleurs</dt><dd>{d.colors}</dd></>}
              {d.material && <><dt className="text-bark-500">Matière</dt><dd>{d.material}</dd></>}
              {d.deadline && <><dt className="text-bark-500">Délai souhaité</dt><dd>{d.deadline}</dd></>}
              {d.budgetPi && <><dt className="text-bark-500">Budget indicatif</dt><dd>{fmtPi(d.budgetPi)}</dd></>}
            </dl>
            {!!d.images?.length && <div className="flex flex-wrap gap-2">{d.images.map((u: string) => <a key={u} href={u} target="_blank" rel="noreferrer"><Img src={u} seed={u} className="h-20 w-20 rounded-xl" /></a>)}</div>}
            {['pending_fee', 'new', 'under_review', 'quote_sent'].includes(d.status) && <button className="btn btn-ghost btn-sm" onClick={cancel}>Annuler ma demande</button>}
          </div>
        </div>
        {d.status !== 'pending_fee' && <Chat quoteId={d.id} />}
      </div>
      {modal && (
        <Modal title="Demander une modification" onClose={() => setModal(false)}>
          <Field label="Que souhaitez-vous changer ?"><textarea className="input" rows={4} value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={1000} autoFocus /></Field>
          <button className="btn btn-primary mt-4 w-full" disabled={busy || !msg.trim()} onClick={() => respond('revise', msg.trim())}>Envoyer</button>
        </Modal>
      )}
    </>
  );
}

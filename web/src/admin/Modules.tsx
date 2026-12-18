import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useApi } from '../lib/useApi';
import { useApp } from '../state/app';
import { ENROLL_STATUS, ORDER_STATUS, PAY_STATUS, QUOTE_STATUS, fmtDate, fmtDateTime, fmtPi } from '../lib/format';
import { Badge, Empty, ErrorBox, Field, Spinner, Tabs } from '../components/ui';
import Chat from '../components/Chat';

export function Dashboard() {
  const s = useApi<any>('/admin/stats');
  if (s.loading) return <Spinner />;
  if (s.error) return <ErrorBox message={s.error} onRetry={s.reload} />;
  const d = s.data;
  const max = Math.max(1, ...d.series.map((x: any) => Number(x.total)));
  const tiles: [string, string | number, string?][] = [
    ['Clients', d.customers], ['Apprenants', d.learners], ['Formations actives', d.activeCourses], ['Produits publiés', d.publishedProducts],
    ['Commandes à traiter', d.ordersToProcess, '/admin/orders'], ['Commandes payées', d.orders, '/admin/orders'], ['Devis en attente', d.pendingQuotes, '/admin/quotes'], ['Devis acceptés', d.acceptedQuotes],
    ['Inscriptions à confirmer', d.pendingEnrollments, '/admin/enrollments'], ['Paiements confirmés', d.confirmedPayments, '/admin/payments'], ['Chiffre d\'affaires', fmtPi(d.revenuePi), '/admin/payments'],
  ];
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {tiles.map(([l, v, to]) => {
          const inner = <><p className="text-xs text-bark-500">{l}</p><p className="mt-1 font-display text-2xl font-semibold text-indigo-800">{v}</p></>;
          return to ? <Link key={l} to={to} className="card p-4 transition hover:-translate-y-0.5">{inner}</Link> : <div key={l} className="card p-4">{inner}</div>;
        })}
      </div>
      <div className="card p-5">
        <h2 className="font-display text-lg">Paiements confirmés · 14 derniers jours</h2>
        <div className="mt-4 flex h-32 items-end gap-1.5" role="img" aria-label="Graphique des paiements par jour">
          {d.series.map((x: any) => <div key={x.day} className="flex-1 rounded-t bg-madder-500/80" title={`${x.day} : ${fmtPi(x.total)}`} style={{ height: `${Math.max(3, (Number(x.total) / max) * 100)}%` }} />)}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-bark-500"><span>{d.series[0]?.day.slice(5)}</span><span>{d.series[d.series.length - 1]?.day.slice(5)}</span></div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="card p-4"><h2 className="font-display text-lg">Dernières commandes</h2>
          {!d.recentOrders.length ? <p className="mt-2 text-sm text-bark-500">Aucune commande.</p> : <ul className="mt-2 divide-y divide-linen-200">{d.recentOrders.map((o: any) => <li key={o.id} className="flex items-center justify-between gap-2 py-2 text-sm"><span>n°{o.number} · {o.userName}</span><Badge status={o.status} map={ORDER_STATUS} /></li>)}</ul>}
          <Link to="/admin/orders" className="mt-2 inline-block text-sm font-semibold text-madder-500">Suivre les commandes →</Link></div>
        <div className="card p-4"><h2 className="font-display text-lg">Dernières demandes de devis</h2>
          {!d.recentQuotes.length ? <p className="mt-2 text-sm text-bark-500">Aucune demande.</p> : <ul className="mt-2 divide-y divide-linen-200">{d.recentQuotes.map((x: any) => <li key={x.id}><Link to={`/admin/quotes/${x.id}`} className="flex items-center justify-between gap-2 py-2 text-sm"><span className="truncate">{x.serviceTitle} · {x.userName}</span><Badge status={x.status} map={QUOTE_STATUS} /></Link></li>)}</ul>}
          <Link to="/admin/quotes" className="mt-2 inline-block text-sm font-semibold text-madder-500">Répondre aux devis →</Link></div>
      </div>
      <div className="grid gap-2 sm:grid-cols-3"><Link className="btn btn-dark" to="/admin/promotions">＋ Publier une offre</Link><Link className="btn btn-dark" to="/admin/products">＋ Ajouter un produit</Link><Link className="btn btn-dark" to="/admin/courses">＋ Ajouter une formation</Link></div>
    </div>
  );
}

export function UsersAdmin() {
  const { toast } = useApp();
  const [term, setTerm] = useState('');
  const u = useApi<any[]>(`/admin/users?q=${encodeURIComponent(term)}`);
  const patch = async (id: string, body: any) => { try { await api.patch(`/admin/users/${id}`, body); u.reload(); } catch (e: any) { toast(e.message, 'error'); } };
  return (
    <div className="space-y-3">
      <h2 className="font-display text-xl">Utilisateurs</h2>
      <input className="input" placeholder="Rechercher…" value={term} onChange={(e) => setTerm(e.target.value)} />
      <p className="text-xs text-bark-500">Pour nommer un formateur ou un administrateur, la personne doit d'abord s'être connectée une fois avec Pi.</p>
      {u.loading ? <Spinner /> : !u.data?.length ? <Empty title="Aucun utilisateur" /> : u.data.map((x) => (
        <div key={x.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div><p className="font-medium">@{x.username} {!x.active && <span className="badge bg-madder-500/15 text-madder-600">Désactivé</span>}</p><p className="text-xs text-bark-500">{x.displayName} · inscrit le {fmtDate(x.createdAt)}</p></div>
          <div className="flex gap-2">
            <select className="input !w-auto !py-2 text-sm" value={x.role} onChange={(e) => patch(x.id, { role: e.target.value })}><option value="client">Client</option><option value="trainer">Formateur</option><option value="admin">Admin</option></select>
            <button className="btn btn-ghost btn-sm" onClick={() => patch(x.id, { active: !x.active })}>{x.active ? 'Désactiver' : 'Réactiver'}</button>
          </div>
        </div>
      ))}
    </div>
  );
}

export function EnrollmentsAdmin() {
  const { toast } = useApp();
  const [st, setSt] = useState('');
  const e = useApi<any[]>(`/admin/enrollments${st ? `?status=${st}` : ''}`);
  const act = async (id: string, status: string) => {
    try { const r = await api.patch(`/admin/enrollments/${id}`, { status }); if (r.refundDue) toast('Cette inscription avait été payée : pensez au remboursement.', 'error'); else toast('Mis à jour.'); e.reload(); }
    catch (err: any) { toast(err.message, 'error'); }
  };
  return (
    <div className="space-y-3">
      <h2 className="font-display text-xl">Inscriptions</h2>
      <Tabs value={st} onChange={setSt} tabs={[['', 'Toutes'], ['pending', 'À confirmer'], ['pending_payment', 'Paiement attendu'], ['confirmed', 'Confirmées'], ['rejected', 'Refusées'], ['cancelled', 'Annulées']]} />
      {e.loading ? <Spinner /> : !e.data?.length ? <Empty title="Aucune inscription" /> : e.data.map((x) => (
        <div key={x.id} className="card space-y-2 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{x.courseTitle}</p><Badge status={x.status} map={ENROLL_STATUS} /></div>
          <p className="text-sm text-bark-500">@{x.username} ({x.userName}){x.userPhone || x.phone ? ` · ${x.phone || x.userPhone}` : ''}{x.email ? ` · ${x.email}` : ''} · {fmtDate(x.createdAt)} · {fmtPi(x.amountPi)}</p>
          {x.message && <p className="rounded-xl bg-linen-100 p-3 text-sm">{x.message}</p>}
          <div className="flex flex-wrap gap-2">
            {x.status === 'pending' && <><button className="btn btn-primary btn-sm" onClick={() => act(x.id, 'confirmed')}>Confirmer</button><button className="btn btn-danger btn-sm" onClick={() => act(x.id, 'rejected')}>Refuser</button></>}
            {['pending_payment', 'confirmed'].includes(x.status) && <button className="btn btn-danger btn-sm" onClick={() => confirm('Annuler cette inscription ?') && act(x.id, 'cancelled')}>Annuler</button>}
          </div>
        </div>
      ))}
    </div>
  );
}

export function QuotesAdmin() {
  const [st, setSt] = useState('');
  const q = useApi<any[]>(`/admin/quotes${st ? `?status=${st}` : ''}`);
  return (
    <div className="space-y-3">
      <h2 className="font-display text-xl">Demandes de devis</h2>
      <Tabs value={st} onChange={setSt} tabs={[['', 'Toutes'], ['new', 'Nouvelles'], ['under_review', 'En étude'], ['quote_sent', 'Devis envoyés'], ['quote_accepted', 'Acceptés'], ['in_production', 'Production'], ['completed', 'Terminées']]} />
      {q.loading ? <Spinner /> : !q.data?.length ? <Empty title="Aucune demande" /> : q.data.map((x) => (
        <Link key={x.id} to={`/admin/quotes/${x.id}`} className="card block p-4 transition hover:-translate-y-0.5">
          <div className="flex items-center justify-between gap-2"><p className="font-medium">{x.serviceTitle}</p><Badge status={x.status} map={QUOTE_STATUS} /></div>
          <p className="text-sm text-bark-500">{x.userName} · ×{x.quantity} · {fmtDateTime(x.updatedAt)}{x.revisionRequested ? ' · ✎ modification demandée' : ''}</p>
        </Link>
      ))}
    </div>
  );
}

export function QuoteAdminDetail() {
  const { id } = useParams();
  const { toast } = useApp();
  const nav = useNavigate();
  const q = useApi<any>(`/admin/quotes/${id}`);
  const [f, setF] = useState<{ pricePi: string; leadTimeDays: string; conditions: string; depositPercent: string } | null>(null);
  const [busy, setBusy] = useState(false);
  if (q.loading) return <Spinner />;
  if (q.error || !q.data) return <ErrorBox message={q.error || 'Introuvable'} />;
  const d = q.data;
  const form = f ?? { pricePi: d.pricePi ?? '', leadTimeDays: d.leadTimeDays ?? '', conditions: d.conditions ?? '', depositPercent: String(d.depositPercent ?? 100) };
  const editable = ['new', 'under_review', 'quote_sent'].includes(d.status);
  const send = async () => {
    setBusy(true);
    try {
      await api.put(`/admin/quotes/${d.id}/proposal`, { pricePi: Number(String(form.pricePi).replace(',', '.')), leadTimeDays: parseInt(String(form.leadTimeDays)), conditions: form.conditions, depositPercent: parseInt(form.depositPercent) || 100 });
      toast('Devis envoyé au client.'); setF(null); q.reload();
    } catch (e: any) { toast(e.message, 'error'); } finally { setBusy(false); }
  };
  const close = async () => { if (!confirm('Clôturer cette demande ?')) return; try { await api.post(`/admin/quotes/${d.id}/close`); nav('/admin/quotes'); } catch (e: any) { toast(e.message, 'error'); } };
  return (
    <div className="space-y-4">
      <Link to="/admin/quotes" className="text-sm text-bark-500">← Demandes</Link>
      <div className="flex items-center justify-between gap-2"><h2 className="font-display text-xl">{d.serviceTitle}</h2><Badge status={d.status} map={QUOTE_STATUS} /></div>
      <div className="card space-y-2 p-4 text-sm">
        <p className="font-medium">@{d.username} ({d.displayName})</p>
        <p className="whitespace-pre-line">{d.description}</p>
        <p className="text-bark-500">Quantité {d.quantity}{d.dimensions && ` · ${d.dimensions}`}{d.colors && ` · ${d.colors}`}{d.material && ` · ${d.material}`}{d.deadline && ` · délai : ${d.deadline}`}{d.budgetPi && ` · budget ${fmtPi(d.budgetPi)}`}</p>
        {!!d.images?.length && <div className="flex flex-wrap gap-2">{d.images.map((u: string) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" className="h-20 w-20 rounded-xl object-cover" /></a>)}</div>}
        {d.revisionRequested && <p className="rounded-xl bg-ochre-400/20 p-2">Le client a demandé une modification (voir les échanges).</p>}
      </div>
      {editable ? (
        <div className="card space-y-3 p-4">
          <h3 className="font-display text-lg">Proposition de devis</h3>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Prix (π)"><input className="input" inputMode="decimal" value={form.pricePi} onChange={(e) => setF({ ...form, pricePi: e.target.value })} /></Field>
            <Field label="Délai (jours)"><input className="input" inputMode="numeric" value={form.leadTimeDays} onChange={(e) => setF({ ...form, leadTimeDays: e.target.value })} /></Field>
          </div>
          <Field label="Acompte à la commande (% du prix)" hint="100 = paiement intégral. Le solde sera demandé ensuite."><input className="input" inputMode="numeric" value={form.depositPercent} onChange={(e) => setF({ ...form, depositPercent: e.target.value })} /></Field>
          <Field label="Conditions de réalisation"><textarea className="input" rows={3} value={form.conditions} onChange={(e) => setF({ ...form, conditions: e.target.value })} /></Field>
          <div className="grid gap-2 sm:grid-cols-2"><button className="btn btn-primary" disabled={busy} onClick={send}>{d.status === 'quote_sent' ? 'Mettre à jour le devis' : 'Envoyer le devis'}</button><button className="btn btn-danger" onClick={close}>Clôturer la demande</button></div>
        </div>
      ) : d.price_pi !== undefined || d.pricePi ? <div className="card p-4 text-sm">Devis : <b>{fmtPi(d.pricePi)}</b> · {d.leadTimeDays} jours · acompte {d.depositPercent} %{d.orderId && <> · <Link className="font-semibold text-madder-500" to="/admin/orders">Voir la commande →</Link></>}</div> : null}
      <Chat quoteId={d.id} />
    </div>
  );
}

const NEXT_PRODUCT: Record<string, [string, string][]> = {
  confirmed: [['in_production', 'Début de préparation']], in_production: [['ready', 'Marquer prête']], ready: [['shipped', 'Partie en livraison']], shipped: [['completed', 'Marquer livrée']],
};
const NEXT_SERVICE: Record<string, [string, string][]> = {
  confirmed: [['in_production', 'Début de la prestation']], in_production: [['ready', 'Prestation terminée']], ready: [['completed', 'Livrée / remise au client']],
};

function DeliveryBlock({ d }: { d: any }) {
  const digits = String(d.phone || '').replace(/[^0-9]/g, '');
  return (
    <div className="rounded-xl bg-linen-100 p-3 text-sm">
      <p className="font-semibold">📦 Livraison : {d.name}</p>
      <p>{[d.address, d.district, d.commune, d.department].filter(Boolean).join(', ')}</p>
      {d.landmark && <p className="text-bark-500">Repère : {d.landmark}</p>}
      <p className="mt-2 flex flex-wrap gap-2">
        <a className="btn btn-dark btn-sm" href={`tel:${String(d.phone).replace(/ /g, '')}`}>Appeler {d.phone}</a>
        {digits && <a className="btn btn-ghost btn-sm" target="_blank" rel="noreferrer" href={`https://wa.me/${digits}`}>WhatsApp</a>}
        {d.lat != null && <a className="btn btn-ghost btn-sm" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${d.lat},${d.lng}`}>Voir sur la carte</a>}
      </p>
    </div>
  );
}

function ScheduleForm({ order, onDone }: { order: any; onDone: () => void }) {
  const { toast } = useApp();
  const [date, setDate] = useState(order.scheduledFor ? String(order.scheduledFor).slice(0, 10) : '');
  const [note, setNote] = useState(order.scheduleNote || '');
  const save = async () => { try { await api.patch(`/admin/orders/${order.id}/schedule`, { date, note }); toast('Prestation programmée, le client est prévenu.'); onDone(); } catch (e: any) { toast(e.message, 'error'); } };
  return (
    <div className="space-y-2 rounded-xl bg-moss-500/10 p-3">
      <p className="text-sm font-semibold text-moss-600">📅 Programmer la prestation</p>
      <div className="grid grid-cols-2 gap-2"><input className="input !py-2" type="date" value={date} onChange={(e) => setDate(e.target.value)} /><input className="input !py-2" placeholder="Note (lieu, heure…)" value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <button className="btn btn-primary btn-sm" disabled={!date} onClick={save}>{order.scheduledFor ? 'Mettre à jour la date' : 'Programmer et prévenir le client'}</button>
    </div>
  );
}
export function OrdersAdmin() {
  const { toast } = useApp();
  const [st, setSt] = useState('');
  const o = useApi<any[]>(`/admin/orders${st ? `?status=${st}` : ''}`);
  const [open, setOpen] = useState<string | null>(null);
  const move = async (id: string, status: string) => {
    try { const r = await api.patch(`/admin/orders/${id}/status`, { status }); toast(r.refundDue ? 'Commande annulée. Elle avait été payée : pensez au remboursement.' : 'Statut mis à jour.', r.refundDue ? 'error' : 'ok'); o.reload(); }
    catch (e: any) { toast(e.message, 'error'); }
  };
  return (
    <div className="space-y-3">
      <h2 className="font-display text-xl">Commandes</h2>
      <Tabs value={st} onChange={setSt} tabs={[['', 'Toutes'], ['pending_payment', 'À payer'], ['confirmed', 'Confirmées'], ['in_production', 'En préparation'], ['ready', 'Prêtes'], ['shipped', 'En livraison'], ['completed', 'Terminées / livrées'], ['cancelled', 'Annulées']]} />
      {o.loading ? <Spinner /> : !o.data?.length ? <Empty title="Aucune commande" /> : o.data.map((x) => (
        <div key={x.id} className="card space-y-2 p-4">
          <div className="flex items-center justify-between gap-2"><p className="font-medium">n°{x.number} · {x.userName}</p><Badge status={x.status} map={ORDER_STATUS} /></div>
          <p className="text-sm text-bark-500">{x.kind === 'quote' ? `Prestation : ${x.serviceTitle}` : x.summary} · {fmtDate(x.createdAt)}</p>
          {x.delivery && x.status !== 'cancelled' && <DeliveryBlock d={x.delivery} />}
          {x.kind === 'quote' && ['confirmed', 'in_production', 'ready'].includes(x.status) && <ScheduleForm order={x} onDone={o.reload} />}
          <p className="text-sm">Total {fmtPi(x.totalPi)} · payé <b>{fmtPi(x.paidPi)}</b>{x.paidPi < x.totalPi && x.status !== 'cancelled' && x.status !== 'pending_payment' ? ' · solde dû' : ''}</p>
          <div className="flex flex-wrap gap-2">
            {(x.kind === 'quote' ? NEXT_SERVICE : NEXT_PRODUCT)[x.status]?.map(([s, l]) => <button key={s} className="btn btn-primary btn-sm" onClick={() => move(x.id, s)}>{l}</button>)}
            {['pending_payment', 'confirmed', 'in_production'].includes(x.status) && <button className="btn btn-danger btn-sm" onClick={() => confirm(`Annuler la commande n°${x.number} ?`) && move(x.id, 'cancelled')}>Annuler</button>}
            <button className="btn btn-ghost btn-sm" onClick={() => setOpen(open === x.id ? null : x.id)}>{open === x.id ? 'Masquer les échanges' : 'Échanges'}</button>
          </div>
          {open === x.id && <Chat orderId={x.id} />}
        </div>
      ))}
    </div>
  );
}

export function PaymentsAdmin() {
  const [st, setSt] = useState('');
  const p = useApi<any[]>(`/admin/payments${st ? `?status=${st}` : ''}`);
  return (
    <div className="space-y-3">
      <h2 className="font-display text-xl">Paiements</h2>
      <Tabs value={st} onChange={setSt} tabs={[['', 'Tous'], ['completed', 'Confirmés'], ['approved', 'En cours'], ['cancelled', 'Annulés'], ['failed', 'Échoués']]} />
      {p.loading ? <Spinner /> : !p.data?.length ? <Empty title="Aucun paiement" /> : <div className="card divide-y divide-linen-200">{p.data.map((x) => (
        <div key={x.id} className="flex items-center justify-between gap-3 p-4">
          <div className="min-w-0"><p className="truncate text-sm font-medium">{x.memo || x.kind}</p><p className="text-xs text-bark-500">{x.userName} · {fmtDateTime(x.createdAt)}{x.txid ? ` · ${x.txid.slice(0, 12)}…` : ''}</p>{x.error && <p className="text-xs font-semibold text-madder-600">⚠ {x.error === 'paid_after_cancellation' ? 'Payé après annulation : à rembourser' : x.error}</p>}</div>
          <div className="text-right"><p className="font-display font-semibold">{fmtPi(x.amountPi)}</p><Badge status={x.status} map={PAY_STATUS} /></div>
        </div>
      ))}</div>}
    </div>
  );
}

export function SettingsAdmin() {
  const { toast } = useApp();
  const s = useApi<any>('/admin/settings');
  const [f, setF] = useState<any | null>(null);
  if (s.loading) return <Spinner />;
  if (s.error) return <ErrorBox message={s.error} />;
  const v = f ?? s.data;
  const labels: [string, string, boolean][] = [['appName', 'Nom de l\'application', false], ['tagline', 'Slogan', false], ['about', 'Présentation de l\'atelier', true], ['quoteFeePi', 'Frais de demande de devis, en π (0 = gratuit)', false], ['contactPhone', 'Téléphone', false], ['contactEmail', 'E-mail', false], ['contactAddress', 'Adresse', false], ['whatsapp', 'WhatsApp', false], ['facebookUrl', 'Page Facebook', false]];
  const save = async () => { try { await api.put('/admin/settings', v); toast('Paramètres enregistrés. Rechargez la page pour voir le nouveau nom partout.'); setF(null); s.reload(); } catch (e: any) { toast(e.message, 'error'); } };
  return (
    <div className="card space-y-4 p-5">
      <h2 className="font-display text-xl">Paramètres de l'application</h2>
      {labels.map(([k, l, area]) => <Field key={k} label={l}>{area ? <textarea className="input" rows={4} value={v[k] || ''} onChange={(e) => setF({ ...v, [k]: e.target.value })} /> : <input className="input" value={v[k] || ''} onChange={(e) => setF({ ...v, [k]: e.target.value })} />}</Field>)}
      <button className="btn btn-primary w-full" onClick={save}>Enregistrer</button>
    </div>
  );
}

export function AuditAdmin() {
  const a = useApi<any[]>('/admin/audit');
  if (a.loading) return <Spinner />;
  return (
    <div className="space-y-3"><h2 className="font-display text-xl">Journal des opérations sensibles</h2>
      <div className="card divide-y divide-linen-200">{a.data?.map((x) => <div key={x.id} className="p-3 text-sm"><b>{x.action}</b> · {x.entity} {x.entityId?.slice(0, 8)} <span className="text-bark-500">· @{x.username || '—'} · {fmtDateTime(x.createdAt)}</span></div>)}</div></div>
  );
}

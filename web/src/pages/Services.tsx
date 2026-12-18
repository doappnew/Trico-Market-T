import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useApp } from '../state/app';
import { useApi } from '../lib/useApi';
import { api } from '../lib/api';
import { Empty, ErrorBox, Field, Img, PageHead, Spinner } from '../components/ui';
import ImageUploader from '../components/ImageUploader';
import { hasPi, payWithPi } from '../lib/pi';
import { fmtPi } from '../lib/format';

export function ServicesList() {
  const list = useApi<any[]>('/services');
  return (
    <>
      <PageHead title="Prestations"><Link to="/quote" className="btn btn-primary btn-sm">Demander un devis</Link></PageHead>
      <div className="container-x pb-10">
        <p className="mb-4 text-bark-500">Une idée précise ? Décrivez-la : l'atelier vous répond avec un prix en π et un délai.</p>
        {list.loading ? <Spinner /> : list.error ? <ErrorBox message={list.error} onRetry={list.reload} /> : !list.data?.length ? <Empty title="Aucune prestation publiée" action={<Link to="/quote" className="btn btn-primary">Faire une demande libre</Link>} /> : (
          <div className="grid gap-4 md:grid-cols-2">
            {list.data.map((s) => (
              <Link key={s.id} to={`/services/${s.slug}`} className="card flex overflow-hidden transition hover:-translate-y-0.5">
                <Img src={s.images?.[0]} seed={s.title} className="w-32 shrink-0 sm:w-44" />
                <div className="p-4"><h3 className="font-display text-lg leading-snug">{s.title}</h3><p className="mt-1 line-clamp-3 text-sm text-bark-500">{s.description}</p><p className="mt-2 text-sm font-semibold text-madder-500">Voir la prestation →</p></div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

export function ServiceDetail() {
  const { ref } = useParams();
  const s = useApi<any>(`/services/${ref}`);
  if (s.loading) return <Spinner />;
  if (s.error || !s.data) return <div className="container-x py-10"><ErrorBox message={s.error || 'Prestation introuvable'} /></div>;
  const d = s.data;
  return (
    <>
      <PageHead title={d.title} back={{ to: '/services', label: 'Prestations' }} />
      <div className="container-x grid gap-6 pb-10 md:grid-cols-2">
        <div className="space-y-2">
          <Img src={d.images?.[0]} seed={d.title} className="aspect-[4/3] rounded-2xl shadow-card" />
          {d.images?.length > 1 && <div className="flex gap-2 overflow-x-auto">{d.images.slice(1).map((u: string) => <Img key={u} src={u} seed={u} className="h-20 w-28 shrink-0 rounded-xl" />)}</div>}
        </div>
        <div className="card h-fit space-y-4 p-5">
          <p className="whitespace-pre-line text-bark-700">{d.description}</p>
          <Link to={`/quote?service=${d.slug}`} className="btn btn-primary w-full">Demander un devis</Link>
        </div>
      </div>
    </>
  );
}

export function QuoteForm() {
  const [sp] = useSearchParams();
  const { toast, settings, refreshUnread } = useApp();
  const fee = Number(String(settings.quoteFeePi || '0').replace(',', '.')) || 0;
  const nav = useNavigate();
  const services = useApi<any[]>('/services');
  const [f, setF] = useState({ serviceId: '', description: '', quantity: '1', dimensions: '', colors: '', material: '', deadline: '', budgetPi: '' });
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const preset = services.data?.find((s) => s.slug === sp.get('service'));
  const serviceId = f.serviceId || preset?.id || '';
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const q = await api.post('/quotes', {
        serviceId: serviceId || null, description: f.description, quantity: Math.max(1, parseInt(f.quantity) || 1),
        dimensions: f.dimensions, colors: f.colors, material: f.material, deadline: f.deadline,
        budgetPi: f.budgetPi ? Number(f.budgetPi.replace(',', '.')) : null, images,
      });
      if (q.status === 'pending_fee') {
        // Frais de demande : la demande n'est transmise à l'atelier qu'une fois les frais réglés en π
        try {
          if (hasPi()) { const r = await payWithPi('quote_fee', q.id); toast(r === 'completed' ? 'Frais réglés : votre demande est transmise à l\'atelier.' : 'Paiement annulé : vous pouvez le reprendre depuis votre demande.', r === 'completed' ? 'ok' : 'error'); refreshUnread(); }
          else toast('Demande enregistrée. Réglez les frais dans le Pi Browser pour la transmettre.', 'error');
        } catch (e: any) { toast(e?.message || 'Le paiement a échoué.', 'error'); }
      } else toast('Demande envoyée. Vous serez notifié de la réponse.');
      nav(`/quotes/${q.id}`);
    } catch (err: any) { toast(err.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHead title="Demande de devis" back={{ to: '/services', label: 'Prestations' }} />
      <form onSubmit={submit} className="container-x max-w-2xl space-y-4 pb-10">
        <p className="rounded-xl bg-indigo-800/5 p-3 text-sm text-bark-700">{fee > 0 ? <>La demande de devis est facturée <b>{fmtPi(fee)}</b> (frais d'étude, payés en π à l'envoi). L'atelier vous répond avec un devis chiffré : vous êtes libre de l'<b>accepter et payer</b> le montant indiqué, ou de le <b>refuser</b>.</> : <>Une demande de devis n'est <b>pas une commande</b> : vous ne payez qu'après avoir accepté la proposition de l'atelier.</>}</p>
        <Field label="Prestation">
          <select className="input" value={serviceId} onChange={set('serviceId')}>
            <option value="">Demande personnalisée (autre)</option>
            {services.data?.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
          </select>
        </Field>
        <Field label="Décrivez votre besoin *"><textarea className="input" rows={5} required minLength={10} maxLength={3000} value={f.description} onChange={set('description')} placeholder="Ce que vous souhaitez, l'usage, le style…" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Quantité"><input className="input" inputMode="numeric" value={f.quantity} onChange={set('quantity')} /></Field>
          <Field label="Délai souhaité"><input className="input" value={f.deadline} onChange={set('deadline')} placeholder="ex. avant le 15 mars" /></Field>
        </div>
        <Field label="Dimensions"><input className="input" value={f.dimensions} onChange={set('dimensions')} placeholder="ex. 2 m × 1,2 m" /></Field>
        <Field label="Couleurs souhaitées"><input className="input" value={f.colors} onChange={set('colors')} /></Field>
        <Field label="Type de matière"><input className="input" value={f.material} onChange={set('material')} placeholder="coton, laine…" /></Field>
        <Field label="Budget indicatif en π (facultatif)"><input className="input" inputMode="decimal" value={f.budgetPi} onChange={set('budgetPi')} /></Field>
        <Field label="Photos ou modèle de référence"><ImageUploader value={images} onChange={setImages} /></Field>
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Envoi…' : fee > 0 ? `Envoyer et payer ${fmtPi(fee)}` : 'Envoyer ma demande'}</button>
      </form>
    </>
  );
}

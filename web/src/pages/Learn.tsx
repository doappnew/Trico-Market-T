import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../state/app';
import { useApi } from '../lib/useApi';
import { api } from '../lib/api';
import { LEVELS } from '../lib/format';
import { Empty, ErrorBox, Field, Img, PageHead, Price, Spinner, Tabs } from '../components/ui';

export function LearnList() {
  const [cat, setCat] = useState('');
  const [level, setLevel] = useState('');
  const cats = useApi<any[]>('/categories?type=course');
  const list = useApi<any[]>(`/courses?${new URLSearchParams({ ...(cat && { category: cat }), ...(level && { level }) })}`);
  return (
    <>
      <PageHead title="Apprentissage" />
      <div className="container-x space-y-3 pb-10">
        <p className="text-bark-500">Du premier point de tricot aux techniques avancées de tissage.</p>
        <Tabs value={cat} onChange={setCat} tabs={[['', 'Toutes'], ...(cats.data || []).map((c): [string, string] => [c.slug, c.name])]} />
        <Tabs value={level} onChange={setLevel} tabs={[['', 'Tous niveaux'], ['beginner', 'Débutant'], ['intermediate', 'Intermédiaire'], ['advanced', 'Avancé']]} />
        {list.loading ? <Spinner /> : list.error ? <ErrorBox message={list.error} onRetry={list.reload} /> : !list.data?.length ? <Empty title="Aucune formation pour le moment" hint="Revenez bientôt ou modifiez les filtres." /> : (
          <div className="grid gap-4 pt-2 md:grid-cols-2 lg:grid-cols-3">
            {list.data.map((c) => (
              <Link key={c.id} to={`/learn/${c.slug}`} className="card overflow-hidden transition hover:-translate-y-0.5">
                <Img src={c.images?.[0]} seed={c.title} className="h-44" />
                <div className="p-4">
                  <p className="text-xs font-semibold text-moss-600">{c.categoryName}</p>
                  <h3 className="mt-1 font-display text-lg leading-snug">{c.title}</h3>
                  <p className="mt-1 text-sm text-bark-500">{LEVELS[c.level]} · {c.duration || 'Durée à préciser'}{c.location ? ` · ${c.location}` : ''}</p>
                  <div className="mt-3 flex items-center justify-between"><Price value={c.pricePi} /><span className={`text-xs font-semibold ${c.seatsLeft ? 'text-bark-500' : 'text-madder-500'}`}>{c.seatsLeft ? `${c.seatsLeft} place${c.seatsLeft > 1 ? 's' : ''}` : 'Complet'}</span></div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

export function CourseDetail() {
  const { ref } = useParams();
  const { user, login, toast } = useApp();
  const nav = useNavigate();
  const c = useApi<any>(`/courses/${ref}`);
  const [form, setForm] = useState({ message: '', phone: '' });
  const [busy, setBusy] = useState(false);

  if (c.loading) return <Spinner />;
  if (c.error || !c.data) return <div className="container-x py-10"><ErrorBox message={c.error || 'Formation introuvable'} /></div>;
  const d = c.data;

  const enroll = async () => {
    if (!user && !(await login())) return;
    setBusy(true);
    try {
      const e = await api.post('/enrollments', { courseId: d.id, ...form });
      toast(e.status === 'pending_payment' ? 'Inscription créée : réglez maintenant pour la confirmer.' : 'Demande envoyée. L\'atelier la confirmera.');
      nav('/activities?tab=enrollments');
    } catch (err: any) { toast(err.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <>
      <PageHead title={d.title} back={{ to: '/learn', label: 'Formations' }} />
      <div className="container-x grid gap-6 pb-10 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-5">
          <Img src={d.images?.[0]} seed={d.title} className="h-56 rounded-2xl shadow-card sm:h-80" />
          {d.images?.length > 1 && <div className="flex gap-2 overflow-x-auto">{d.images.slice(1).map((u: string) => <Img key={u} src={u} seed={u} className="h-20 w-28 shrink-0 rounded-xl" />)}</div>}
          <div className="card space-y-4 p-5">
            <h2 className="font-display text-xl">Description</h2><p className="whitespace-pre-line text-bark-700">{d.description}</p>
            {d.program && <><h2 className="font-display text-xl">Programme</h2><p className="whitespace-pre-line text-bark-700">{d.program}</p></>}
            {d.conditions && <><h2 className="font-display text-xl">Conditions d'inscription</h2><p className="whitespace-pre-line text-bark-700">{d.conditions}</p></>}
            {d.videoUrl && <a className="btn btn-ghost" href={d.videoUrl} target="_blank" rel="noreferrer">▶ Voir la vidéo de présentation</a>}
          </div>
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="card space-y-3 p-5">
            <Price value={d.pricePi} className="text-3xl" />
            <dl className="grid grid-cols-2 gap-y-2 text-sm">
              <dt className="text-bark-500">Niveau</dt><dd className="font-medium">{LEVELS[d.level]}</dd>
              <dt className="text-bark-500">Durée</dt><dd className="font-medium">{d.duration || '—'}</dd>
              <dt className="text-bark-500">Lieu</dt><dd className="font-medium">{d.location || '—'}</dd>
              <dt className="text-bark-500">Formateur</dt><dd className="font-medium">{d.trainerName || '—'}</dd>
              <dt className="text-bark-500">Places</dt><dd className="font-medium">{d.seatsLeft} / {d.seats}</dd>
            </dl>
          </div>
          <div className="card space-y-3 p-5">
            <h2 className="font-display text-lg">S'inscrire</h2>
            <Field label="Téléphone (facultatif)"><input className="input" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            <Field label="Message au formateur (facultatif)"><textarea className="input" rows={3} maxLength={1000} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></Field>
            <button className="btn btn-primary w-full" disabled={busy || d.seatsLeft === 0} onClick={enroll}>{d.seatsLeft === 0 ? 'Formation complète' : d.pricePi > 0 ? 'Réserver ma place' : 'Envoyer ma demande'}</button>
            {d.pricePi > 0 && <p className="text-xs text-bark-500">Votre place est confirmée après le paiement en π.</p>}
          </div>
        </aside>
      </div>
    </>
  );
}

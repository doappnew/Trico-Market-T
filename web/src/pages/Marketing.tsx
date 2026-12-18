import { useApi } from '../lib/useApi';
import { useApp } from '../state/app';
import { Link } from 'react-router-dom';
import TextileArt from '../components/TextileArt';
import { SmartLink } from '../components/Carousel';
import { Empty, ErrorBox, Img, PageHead, Spinner } from '../components/ui';

export function PromoCard({ p }: { p: any }) {
  const { toast } = useApp();
  const share = async () => {
    const url = p.link?.startsWith('/') ? location.origin + p.link : p.link || location.origin;
    try {
      if (navigator.share) await navigator.share({ title: p.title, text: p.subtitle, url });
      else { await navigator.clipboard.writeText(url); toast('Lien copié.'); }
    } catch { /* partage annulé */ }
  };
  return (
    <article className="card flex flex-col overflow-hidden">
      <div className="relative">
        <Img src={p.images?.[0]} seed={p.title} className="h-44" />
        <span className={`badge absolute left-3 top-3 ${p.kind === 'news' ? 'bg-indigo-800 text-linen-50' : 'bg-madder-500 text-white'}`}>{p.kind === 'news' ? 'Actualité' : 'Offre'}</span>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-display text-lg leading-snug">{p.title}</h3>
        {p.subtitle && <p className="mt-1 text-sm text-bark-500">{p.subtitle}</p>}
        <div className="mt-auto flex items-center justify-between gap-2 pt-4">
          {p.link ? <SmartLink to={p.link} className="btn btn-primary btn-sm">{p.ctaLabel || 'Découvrir'}</SmartLink> : <span />}
          <button onClick={share} className="btn btn-ghost btn-sm" aria-label="Partager">Partager</button>
        </div>
      </div>
    </article>
  );
}

/** Esplanade marketing : offres, nouveautés et actualités publiées par l'atelier. */
export default function Marketing() {
  const promos = useApi<any[]>('/promotions');
  return (
    <>
      <PageHead title="Offres et actualités" />
      <div className="container-x pb-10">
        <p className="mb-4 text-bark-500">Nouveautés, promotions et événements de l'atelier.</p>
        {promos.loading ? <Spinner /> : promos.error ? <ErrorBox message={promos.error} onRetry={promos.reload} /> : !promos.data?.length ? (
          <Empty title="Aucune offre pour le moment" hint="Revenez bientôt, ou découvrez déjà nos créations." action={<Link to="/shop" className="btn btn-primary">Voir la boutique</Link>} />
        ) : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{promos.data.map((p) => <PromoCard key={p.id} p={p} />)}</div>}
      </div>
    </>
  );
}

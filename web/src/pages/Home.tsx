import { Link } from 'react-router-dom';
import { useApp } from '../state/app';
import { useApi } from '../lib/useApi';
import TextileArt from '../components/TextileArt';
import Carousel, { Slide } from '../components/Carousel';
import { PromoCard } from './Marketing';
import { Img, Price, Section } from '../components/ui';
import { LEVELS } from '../lib/format';

export default function Home() {
  const { settings, user } = useApp();
  const courses = useApi<any[]>('/courses');
  const products = useApi<any[]>('/products');
  const services = useApi<any[]>('/services');
  const testimonials = useApi<any[]>('/testimonials');
  const promos = useApi<any[]>('/promotions');

  const adminSlides: Slide[] = (promos.data || []).filter((p) => p.kind === 'carousel').map((p) => ({ key: p.id, title: p.title, subtitle: p.subtitle, image: p.images?.[0], link: p.link, cta: p.ctaLabel || 'Découvrir', seed: p.title }));
  // Le carrousel est entièrement géré par l'administrateur (Administration → Carrousel et offres).
  // Les diapositives de départ ne s'affichent que tant qu'aucune n'est publiée.
  const defaultSlides: Slide[] = [
    {
      key: 'welcome', seed: 'hero-weave', image: '/catalogue/boutique-pagnes.jpg', eyebrow: 'Tissage · Tricotage · Transmission', title: settings.appName,
      subtitle: settings.tagline || 'Apprenez, créez et commandez des pièces textiles faites à la main.',
      actions: <><Link to="/learn" className="btn btn-primary">Découvrir nos formations</Link><Link to="/shop" className="btn bg-white/10 text-linen-50 ring-1 ring-white/30 hover:bg-white/20">Voir nos créations</Link></>,
    },
    { key: 'd1', seed: 'slide-learn', image: '/catalogue/atelier-couture.jpg', eyebrow: 'Atelier de formation', title: 'Apprenez le tissage et le tricot', subtitle: 'Des modules du débutant à l\'avancé, en atelier avec un formateur.', link: '/learn', cta: 'Voir les formations' },
    { key: 'd2', seed: 'slide-shop', image: '/catalogue/kanvo.jpg', eyebrow: 'Boutique', title: 'Créations faites main, livrées partout au Bénin', subtitle: 'Tissus, pulls, écharpes, sacs : réglez en π, nous livrons chez vous.', link: '/shop', cta: 'Entrer dans la boutique' },
    { key: 'd3', seed: 'slide-quote', image: '/catalogue/metier-a-tisser.jpg', eyebrow: 'Sur mesure', title: 'Votre projet, fait par nos artisans', subtitle: 'Demandez un devis, recevez un prix en π, suivez la réalisation.', link: '/services', cta: 'Voir les prestations' },
  ];
  const slides: Slide[] = adminSlides.length ? adminSlides : defaultSlides;
  const marketing = (promos.data || []).filter((p) => p.kind !== 'carousel');

  return (
    <>
      {/* Carrousel d'accueil */}
      <div className="relative">
        <Carousel slides={slides} />
        {user?.role === 'admin' && <Link to="/admin/promotions" data-no-i18n className="absolute right-3 top-3 z-10 rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold text-indigo-800 shadow">✎ Modifier le carrousel</Link>}
      </div>

      {/* Activités */}
      <Section eyebrow="L'atelier" title="Trois façons de partager notre savoir-faire">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            ['Apprendre', 'Des modules de formation de l\'initiation aux techniques avancées, en atelier avec un formateur.', '/learn', 'Voir les formations'],
            ['Découvrir et acheter', 'Tissus, pulls, écharpes, sacs : des pièces faites main, payées en π et livrées partout au Bénin.', '/shop', 'Entrer dans la boutique'],
            ['Faire sur mesure', 'Décrivez votre projet, recevez un devis en π, puis suivez la fabrication.', '/services', 'Demander un devis'],
          ].map(([t, d, to, cta], i) => (
            <Link key={t} to={to} className="card group overflow-hidden transition hover:-translate-y-0.5">
              <div className="h-32"><img src={['/catalogue/metier-a-tisser.jpg', '/catalogue/pagnes-rayes-empiles.jpg', '/catalogue/croquis-creation.jpg'][i]} alt="" loading="lazy" className="h-full w-full object-cover" /></div>
              <div className="p-5"><h3 className="font-display text-xl">{t}</h3><p className="mt-1 text-sm text-bark-500">{d}</p><p className="mt-3 text-sm font-semibold text-madder-500 group-hover:underline">{cta} →</p></div>
            </Link>
          ))}
        </div>
      </Section>

      {/* Esplanade marketing (uniquement les offres publiées par l'atelier) */}
      {!!marketing.length && (
        <section className="bg-madder-500/5">
          <Section eyebrow="Esplanade marketing" title="Offres et actualités" action={<Link to="/marketing" className="text-sm font-semibold text-madder-500">Tout voir →</Link>}>
            <div className="grid gap-4 md:grid-cols-3">{marketing.slice(0, 3).map((p) => <PromoCard key={p.id} p={p} />)}</div>
          </Section>
        </section>
      )}

      {/* Formations récentes */}
      {!!courses.data?.length && (
        <Section eyebrow="Atelier de formation" title="Modules de formation récents" action={<Link to="/learn" className="text-sm font-semibold text-madder-500">Tout voir →</Link>}>
          <div className="grid gap-4 md:grid-cols-3">
            {courses.data.slice(0, 3).map((c) => (
              <Link key={c.id} to={`/learn/${c.slug}`} className="card overflow-hidden transition hover:-translate-y-0.5">
                <Img src={c.images?.[0]} seed={c.title} className="h-40" />
                <div className="p-4">
                  <p className="text-xs font-semibold text-moss-600">{LEVELS[c.level]} · {c.duration}</p>
                  <h3 className="mt-1 font-display text-lg leading-snug">{c.title}</h3>
                  <div className="mt-3 flex items-center justify-between"><Price value={c.pricePi} /><span className="text-xs text-bark-500">{c.seatsLeft} place{c.seatsLeft > 1 ? 's' : ''}</span></div>
                </div>
              </Link>
            ))}
          </div>
        </Section>
      )}

      {/* Galerie */}
      {!!products.data?.length && (
        <section className="bg-linen-200/60">
          <Section eyebrow="Boutique" title="Dernières créations" action={<Link to="/shop" className="text-sm font-semibold text-madder-500">Toute la boutique →</Link>}>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
              {products.data.slice(0, 8).map((p) => (
                <Link key={p.id} to={`/shop/${p.slug}`} className="card overflow-hidden transition hover:-translate-y-0.5">
                  <Img src={p.images?.[0]} seed={p.name} className="aspect-square" />
                  <div className="p-3"><p className="line-clamp-2 text-sm font-medium text-bark-900">{p.name}</p><div className="mt-1 flex items-center justify-between"><Price value={p.pricePi} className="text-sm" />{p.availability === 'made_to_order' && <span className="text-[10px] font-semibold text-ochre-500">Sur commande</span>}</div></div>
                </Link>
              ))}
            </div>
          </Section>
        </section>
      )}

      {/* Prestations */}
      {!!services.data?.length && (
        <Section eyebrow="Sur mesure" title="Prestations personnalisées">
          <div className="grid gap-3 sm:grid-cols-2">
            {services.data.map((s) => (
              <Link key={s.id} to={`/services/${s.slug}`} className="card flex items-center gap-4 p-3 transition hover:-translate-y-0.5">
                <Img src={s.images?.[0]} seed={s.title} className="h-20 w-20 shrink-0 rounded-xl" />
                <div><h3 className="font-display text-lg leading-snug">{s.title}</h3><p className="line-clamp-2 text-sm text-bark-500">{s.description}</p></div>
              </Link>
            ))}
          </div>
        </Section>
      )}

      {/* Comment demander un devis */}
      <section className="bg-indigo-800 text-linen-50">
        <div className="container-x py-12 sm:py-16">
          <p className="eyebrow !text-ochre-300">Mode d'emploi</p>
          <h2 className="section-title !text-linen-50">Comment demander un devis</h2>
          <ol className="mt-8 grid gap-4 sm:grid-cols-4">
            {[['Décrivez', 'Votre projet, les dimensions, les couleurs, une photo de référence.'], ['Recevez', 'L\'atelier étudie et vous propose un prix en π, un délai et des conditions.'], ['Validez', 'Acceptez, refusez ou demandez une modification.'], ['Suivez', 'Réglez en π, puis suivez la fabrication jusqu\'à la remise.']].map(([t, d], i) => (
              <li key={t} className="rounded-2xl bg-white/5 p-5 ring-1 ring-white/10"><span className="font-display text-3xl text-ochre-300">{i + 1}</span><p className="mt-2 font-display text-lg">{t}</p><p className="mt-1 text-sm text-linen-300">{d}</p></li>
            ))}
          </ol>
          <Link to="/quote" className="btn btn-primary mt-8">Demander un devis</Link>
        </div>
      </section>

      {/* L'atelier */}
      <Section eyebrow="À propos" title={`L'atelier ${settings.appName}`}>
        <div className="grid items-center gap-6 md:grid-cols-2">
          <div className="h-56 overflow-hidden rounded-2xl shadow-card"><img src="/catalogue/atelier-couture.jpg" alt="" loading="lazy" className="h-full w-full object-cover" /></div>
          <div><p className="text-lg leading-relaxed text-bark-700">{settings.about}</p><p className="mt-3 text-bark-500">Chaque pièce est pensée, tissée ou tricotée à la main, et chaque formation transmet un métier vivant.</p></div>
        </div>
      </Section>

      {/* Témoignages (uniquement ceux publiés par l'atelier) */}
      {!!testimonials.data?.length && (
        <Section eyebrow="Ils nous font confiance" title="Témoignages">
          <div className="grid gap-4 md:grid-cols-3">
            {testimonials.data.slice(0, 3).map((t) => (
              <figure key={t.id} className="card p-5"><p className="text-ochre-400" aria-label={`${t.rating} sur 5`}>{'★'.repeat(t.rating)}</p><blockquote className="mt-2 text-bark-700">« {t.text} »</blockquote><figcaption className="mt-3 text-sm font-semibold text-indigo-800">{t.author}</figcaption></figure>
            ))}
          </div>
        </Section>
      )}
    </>
  );
}

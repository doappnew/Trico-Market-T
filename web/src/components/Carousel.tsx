import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import TextileArt from './TextileArt';

export type Slide = { key: string; title: string; subtitle?: string; image?: string | null; link?: string | null; cta?: string; seed: string; actions?: ReactNode; eyebrow?: string };

export function SmartLink({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  return to.startsWith('/') ? <Link to={to} className={className}>{children}</Link> : <a href={to} target="_blank" rel="noopener noreferrer" className={className}>{children}</a>;
}

/** Carrousel plein écran : défilement automatique, balayage tactile, flèches et points. */
export default function Carousel({ slides }: { slides: Slide[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(0);
  const idxRef = useRef(0);
  const pausedUntil = useRef(0);
  const n = slides.length;

  const go = useCallback((k: number) => {
    const el = ref.current; if (!el) return;
    const t = (k + n) % n;
    el.scrollTo({ left: t * el.clientWidth, behavior: 'smooth' });
  }, [n]);

  useEffect(() => {
    if (n < 2 || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => { if (Date.now() > pausedUntil.current && !document.hidden) go(idxRef.current + 1); }, 5000);
    return () => clearInterval(t);
  }, [go, n]);

  const onScroll = () => {
    const el = ref.current; if (!el) return;
    const k = Math.round(el.scrollLeft / el.clientWidth);
    if (k !== idxRef.current) { idxRef.current = k; setIdx(k); }
  };
  const pause = () => { pausedUntil.current = Date.now() + 8000; };

  return (
    <section className="relative isolate bg-indigo-900" aria-roledescription="carrousel" aria-label="À la une" onPointerDown={pause} onMouseEnter={pause} onFocus={pause}>
      <div ref={ref} onScroll={onScroll} className="flex h-[400px] snap-x snap-mandatory overflow-x-auto scroll-smooth sm:h-[460px] md:h-[500px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {slides.map((s, i) => (
          <div key={s.key} className="relative h-full w-full shrink-0 snap-center" role="group" aria-roledescription="diapositive" aria-label={`${i + 1} sur ${n}`}>
            <div className="absolute inset-0 -z-10">
              {s.image ? <img src={s.image} alt="" className="h-full w-full object-cover" loading={i === 0 ? 'eager' : 'lazy'} /> : <TextileArt seed={s.seed} />}
              <div className="absolute inset-0 bg-gradient-to-t from-indigo-900/95 via-indigo-900/55 to-indigo-900/20 md:bg-gradient-to-r md:from-indigo-900/90 md:via-indigo-900/50 md:to-transparent" />
            </div>
            <div className="container-x flex h-full flex-col justify-end pb-14 md:justify-center md:pb-0">
              <div className="max-w-xl">
                {s.eyebrow && <p className="eyebrow !text-ochre-300">{s.eyebrow}</p>}
                <h2 className="mt-2 font-display text-3xl font-semibold leading-[1.1] !text-linen-50 sm:text-5xl">{s.title}</h2>
                {s.subtitle && <p className="mt-3 text-base text-linen-200 sm:text-lg">{s.subtitle}</p>}
                <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                  {s.actions}
                  {s.link && s.cta && <SmartLink to={s.link} className="btn btn-primary">{s.cta}</SmartLink>}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
      {n > 1 && <>
        <button onClick={() => { pause(); go(idx - 1); }} className="absolute left-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/20 text-xl text-white backdrop-blur hover:bg-white/30 md:grid" aria-label="Précédent">‹</button>
        <button onClick={() => { pause(); go(idx + 1); }} className="absolute right-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/20 text-xl text-white backdrop-blur hover:bg-white/30 md:grid" aria-label="Suivant">›</button>
        <div className="absolute inset-x-0 bottom-4 flex justify-center gap-2">
          {slides.map((s, i) => <button key={s.key} onClick={() => { pause(); go(i); }} aria-label={`Diapositive ${i + 1}`} aria-current={i === idx} className={`h-2 rounded-full transition-all ${i === idx ? 'w-7 bg-ochre-400' : 'w-2 bg-white/50'}`} />)}
        </div>
      </>}
    </section>
  );
}

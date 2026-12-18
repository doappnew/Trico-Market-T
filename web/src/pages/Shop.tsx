import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../state/app';
import { useApi } from '../lib/useApi';
import { api } from '../lib/api';
import { fmtPi } from '../lib/format';
import { Empty, ErrorBox, Img, PageHead, Price, Spinner, Tabs } from '../components/ui';

function Heart({ product }: { product: any }) {
  const { user, toast } = useApp();
  const favs = useApi<any[]>(user ? '/favorites' : null, [user?.id]);
  const on = !!favs.data?.some((p) => p.id === product.id);
  const toggle = async () => {
    if (!user) return toast('Connectez-vous pour utiliser les favoris.', 'error');
    try { on ? await api.del(`/favorites/${product.id}`) : await api.put(`/favorites/${product.id}`); favs.reload(); } catch (e: any) { toast(e.message, 'error'); }
  };
  return <button onClick={toggle} className="btn btn-ghost" aria-pressed={on}>{on ? '♥ Dans mes favoris' : '♡ Ajouter aux favoris'}</button>;
}

export function ShopList() {
  const [cat, setCat] = useState('');
  const [term, setTerm] = useState('');
  const [avail, setAvail] = useState('');
  const [sort, setSort] = useState('');
  const cats = useApi<any[]>('/categories?type=product');
  const params = new URLSearchParams({ ...(cat && { category: cat }), ...(term && { q: term }), ...(avail && { availability: avail }), ...(sort && { sort }) });
  const list = useApi<any[]>(`/products?${params}`);
  return (
    <>
      <PageHead title="Boutique" />
      <div className="container-x space-y-3 pb-10">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input className="input" placeholder="Rechercher un produit…" value={term} onChange={(e) => setTerm(e.target.value)} aria-label="Recherche" />
          <select className="input sm:w-56" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Tri"><option value="">Plus récents</option><option value="price_asc">Prix croissant</option><option value="price_desc">Prix décroissant</option><option value="name">Nom (A–Z)</option></select>
        </div>
        <Tabs value={cat} onChange={setCat} tabs={[['', 'Tout'], ...(cats.data || []).map((c): [string, string] => [c.slug, c.name])]} />
        <Tabs value={avail} onChange={setAvail} tabs={[['', 'Tous'], ['in_stock', 'Disponibles'], ['made_to_order', 'Sur commande']]} />
        {list.loading ? <Spinner /> : list.error ? <ErrorBox message={list.error} onRetry={list.reload} /> : !list.data?.length ? <Empty title="Aucun produit trouvé" hint="Essayez d'autres filtres." /> : (
          <div className="grid grid-cols-2 gap-3 pt-2 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {list.data.map((p) => (
              <Link key={p.id} to={`/shop/${p.slug}`} className="card overflow-hidden transition hover:-translate-y-0.5">
                <div className="relative"><Img src={p.images?.[0]} seed={p.name} className="aspect-square" />
                  {p.availability === 'made_to_order' ? <span className="badge absolute left-2 top-2 bg-ochre-400 text-bark-900">Sur commande</span> : p.stockQty === 0 ? <span className="badge absolute left-2 top-2 bg-madder-500 text-white">Épuisé</span> : null}</div>
                <div className="p-3"><p className="text-xs text-bark-500">{p.categoryName}</p><p className="line-clamp-2 font-medium text-bark-900">{p.name}</p><Price value={p.pricePi} className="text-sm" /></div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

export function ProductDetail() {
  const { ref } = useParams();
  const { addToCart, toast } = useApp();
  const nav = useNavigate();
  const p = useApi<any>(`/products/${ref}`);
  const [qty, setQty] = useState(1);
  const [idx, setIdx] = useState(0);
  if (p.loading) return <Spinner />;
  if (p.error || !p.data) return <div className="container-x py-10"><ErrorBox message={p.error || 'Produit introuvable'} /></div>;
  const d = p.data;
  const soldOut = d.availability === 'in_stock' && d.stockQty === 0;
  const add = () => {
    addToCart({ productId: d.id, qty, name: d.name, pricePi: d.pricePi, image: d.images?.[0], availability: d.availability, stockQty: d.stockQty, slug: d.slug });
    toast('Ajouté au panier');
  };
  return (
    <>
      <PageHead title={d.name} back={{ to: '/shop', label: 'Boutique' }} />
      <div className="container-x grid gap-6 pb-10 md:grid-cols-2">
        <div className="space-y-2">
          <Img src={d.images?.[idx]} seed={d.name} className="aspect-square rounded-2xl shadow-card" />
          {d.images?.length > 1 && <div className="flex gap-2 overflow-x-auto">{d.images.map((u: string, i: number) => <button key={u} onClick={() => setIdx(i)} className={`shrink-0 rounded-xl ring-2 ${i === idx ? 'ring-madder-500' : 'ring-transparent'}`}><Img src={u} seed={u} className="h-16 w-16 rounded-xl" /></button>)}</div>}
        </div>
        <div className="space-y-4">
          <div className="card space-y-3 p-5">
            <p className="text-sm text-bark-500">{d.categoryName}</p>
            <Price value={d.pricePi} className="text-3xl" />
            {d.availability === 'made_to_order'
              ? <p className="rounded-xl bg-ochre-400/20 p-3 text-sm"><b>Fabriqué sur commande</b>{d.leadTimeDays ? ` · délai d'environ ${d.leadTimeDays} jours` : ''}</p>
              : <p className={`text-sm font-medium ${soldOut ? 'text-madder-600' : 'text-moss-600'}`}>{soldOut ? 'Épuisé' : `En stock : ${d.stockQty} disponible${d.stockQty > 1 ? 's' : ''}`}</p>}
            <div className="flex items-center gap-3">
              <div className="flex items-center rounded-xl border border-linen-300 bg-white">
                <button className="h-11 w-11 text-xl" onClick={() => setQty(Math.max(1, qty - 1))} aria-label="Moins">−</button>
                <span className="w-8 text-center font-semibold">{qty}</span>
                <button className="h-11 w-11 text-xl" onClick={() => setQty(Math.min(d.availability === 'in_stock' ? d.stockQty : 99, qty + 1))} aria-label="Plus">+</button>
              </div>
              <button className="btn btn-ghost flex-1" disabled={soldOut} onClick={add}>Ajouter au panier</button>
            </div>
            <button className="btn btn-primary w-full" disabled={soldOut} onClick={() => { add(); nav('/checkout'); }}>Acheter maintenant</button>
            <div className="flex flex-wrap gap-2"><Heart product={d} />{d.availability === 'made_to_order' && <button className="btn btn-ghost" onClick={() => nav('/services')}>Personnaliser (devis)</button>}</div>
          </div>
          <div className="card space-y-3 p-5">
            <h2 className="font-display text-lg">Description</h2><p className="whitespace-pre-line">{d.description}</p>
            {d.characteristics && <><h2 className="font-display text-lg">Caractéristiques</h2><p className="whitespace-pre-line">{d.characteristics}</p></>}
            {d.sellerName && <p className="text-sm text-bark-500">Vendu par {d.sellerName}</p>}
          </div>
        </div>
      </div>
    </>
  );
}

export function Cart() {
  const { cart, setQty, removeFromCart, user, login } = useApp();
  const nav = useNavigate();
  const total = cart.reduce((n, l) => n + l.pricePi * l.qty, 0);
  const checkout = async () => {
    if (!user && !(await login())) return;
    nav('/checkout');
  };
  return (
    <>
      <PageHead title="Panier" />
      <div className="container-x pb-10">
        {!cart.length ? <Empty title="Votre panier est vide" action={<Link to="/shop" className="btn btn-primary">Voir la boutique</Link>} /> : (
          <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
            <div className="space-y-3">
              {cart.map((l) => (
                <div key={l.productId} className="card flex gap-3 p-3">
                  <Img src={l.image} seed={l.name} className="h-20 w-20 shrink-0 rounded-xl" />
                  <div className="min-w-0 flex-1">
                    <Link to={`/shop/${l.slug}`} className="line-clamp-2 font-medium">{l.name}</Link>
                    <p className="text-sm text-bark-500">{fmtPi(l.pricePi)}{l.availability === 'made_to_order' ? ' · sur commande' : ''}</p>
                    <div className="mt-2 flex items-center gap-3">
                      <div className="flex items-center rounded-lg border border-linen-300"><button className="h-9 w-9" onClick={() => setQty(l.productId, l.qty - 1)} aria-label="Moins">−</button><span className="w-7 text-center text-sm font-semibold">{l.qty}</span><button className="h-9 w-9" onClick={() => setQty(l.productId, l.qty + 1)} aria-label="Plus">+</button></div>
                      <button className="text-sm text-madder-600" onClick={() => removeFromCart(l.productId)}>Retirer</button>
                    </div>
                  </div>
                  <p className="font-display font-semibold">{fmtPi(l.pricePi * l.qty)}</p>
                </div>
              ))}
            </div>
            <div className="card h-fit space-y-3 p-5">
              <div className="flex justify-between text-lg"><span>Total</span><Price value={total} className="text-xl" /></div>
              <button className="btn btn-primary w-full" onClick={checkout}>Acheter · saisir ma livraison</button>
              <p className="text-xs text-bark-500">Étape suivante : vos coordonnées et votre localisation de livraison au Bénin, puis le paiement en π.</p>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

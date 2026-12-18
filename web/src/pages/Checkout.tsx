import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../state/app';
import { api } from '../lib/api';
import { payWithPi, hasPi } from '../lib/pi';
import { DEPARTMENTS, fmtPi } from '../lib/format';
import { Empty, Field, Img, PageHead, Price } from '../components/ui';

/** Achat : coordonnées, localisation de livraison au Bénin, puis paiement unique en π. */
export default function Checkout() {
  const { cart, clearCart, user, toast, refreshUnread } = useApp();
  const nav = useNavigate();
  const [f, setF] = useState({ name: user?.displayName || '', phone: user?.phone || '', department: '', commune: user?.city || '', district: '', address: '', landmark: '', note: '' });
  const [geo, setGeo] = useState<{ lat: number; lng: number } | null>(null);
  const [geoBusy, setGeoBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const total = cart.reduce((n, l) => n + l.pricePi * l.qty, 0);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });

  if (!cart.length) return (<><PageHead title="Achat" /><div className="container-x pb-10"><Empty title="Votre panier est vide" action={<Link to="/shop" className="btn btn-primary">Voir la boutique</Link>} /></div></>);

  const locate = () => {
    if (!navigator.geolocation) return toast('La localisation n\'est pas disponible sur cet appareil.', 'error');
    setGeoBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setGeo({ lat: Math.round(p.coords.latitude * 1e6) / 1e6, lng: Math.round(p.coords.longitude * 1e6) / 1e6 }); setGeoBusy(false); toast('Position enregistrée.'); },
      () => { setGeoBusy(false); toast('Position refusée : décrivez l\'adresse et un repère.', 'error'); },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    let orderId = '';
    try {
      const o = await api.post('/orders', {
        items: cart.map((l) => ({ productId: l.productId, qty: l.qty })), note: f.note,
        delivery: { name: f.name, phone: f.phone, department: f.department, commune: f.commune, district: f.district, address: f.address, landmark: f.landmark, lat: geo?.lat ?? null, lng: geo?.lng ?? null },
      });
      orderId = o.id; clearCart();
    } catch (err: any) { toast(err.message, 'error'); setBusy(false); return; }
    // Paiement unique en π ; en cas d'annulation, la commande reste à régler depuis sa page.
    try {
      if (hasPi()) {
        const r = await payWithPi('order', orderId);
        toast(r === 'completed' ? 'Paiement confirmé. L\'atelier prépare votre livraison.' : 'Paiement annulé : vous pouvez le reprendre depuis votre commande.', r === 'completed' ? 'ok' : 'error');
        refreshUnread();
      } else toast('Commande créée. Le paiement en π se fait dans le Pi Browser.', 'error');
    } catch (err: any) { toast(err?.message || 'Le paiement a échoué.', 'error'); }
    nav(`/orders/${orderId}`);
  };

  return (
    <>
      <PageHead title="Finaliser mon achat" back={{ to: '/cart', label: 'Panier' }} />
      <form onSubmit={submit} className="container-x grid gap-5 pb-10 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <div className="card space-y-4 p-5">
            <h2 className="font-display text-lg">1 · Vos coordonnées</h2>
            <Field label="Nom et prénom du destinataire *"><input className="input" required minLength={2} value={f.name} onChange={set('name')} autoComplete="name" /></Field>
            <Field label="Téléphone (WhatsApp si possible) *" hint="Le livreur vous appellera à ce numéro."><input className="input" required inputMode="tel" pattern="\+?[0-9 ]{8,20}" placeholder="+229 01 00 00 00 00" value={f.phone} onChange={set('phone')} autoComplete="tel" /></Field>
          </div>
          <div className="card space-y-4 p-5">
            <h2 className="font-display text-lg">2 · Localisation de livraison (Bénin)</h2>
            <Field label="Département *"><select className="input" required value={f.department} onChange={set('department')}><option value="">Choisir…</option>{DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}</select></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Commune *"><input className="input" required value={f.commune} onChange={set('commune')} placeholder="ex. Cotonou" /></Field>
              <Field label="Quartier / village"><input className="input" value={f.district} onChange={set('district')} /></Field>
            </div>
            <Field label="Adresse précise *"><textarea className="input" required rows={2} minLength={3} maxLength={300} value={f.address} onChange={set('address')} placeholder="Rue, maison, indications pour vous trouver" /></Field>
            <Field label="Point de repère"><input className="input" value={f.landmark} onChange={set('landmark')} placeholder="ex. face à l'école, près du marché" /></Field>
            <div>
              <button type="button" className="btn btn-ghost w-full" onClick={locate} disabled={geoBusy}>{geo ? '✓ Position GPS enregistrée (actualiser)' : geoBusy ? 'Localisation…' : '📍 Utiliser ma position actuelle'}</button>
              <p className="mt-1 text-xs text-bark-500">Facultatif : aide le livreur à vous trouver.</p>
            </div>
            <Field label="Message pour l'atelier (facultatif)"><textarea className="input" rows={2} maxLength={1000} value={f.note} onChange={set('note')} /></Field>
          </div>
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="card divide-y divide-linen-200">
            {cart.map((l) => (
              <div key={l.productId} className="flex items-center gap-3 p-3"><Img src={l.image} seed={l.name} className="h-14 w-14 shrink-0 rounded-lg" /><div className="min-w-0 flex-1"><p className="line-clamp-1 text-sm font-medium">{l.name}</p><p className="text-xs text-bark-500">{l.qty} × {fmtPi(l.pricePi)}{l.availability === 'made_to_order' ? ' · sur commande' : ''}</p></div><p className="text-sm font-semibold">{fmtPi(l.qty * l.pricePi)}</p></div>
            ))}
            <div className="flex items-center justify-between p-4 text-lg"><span>Total à payer</span><Price value={total} className="text-xl" /></div>
          </div>
          <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Traitement…' : `Acheter et payer ${fmtPi(total)}`}</button>
          <p className="text-xs text-bark-500">3 · Paiement unique en π via Pi Network. L'atelier reçoit votre commande après confirmation du paiement et livre partout au Bénin.</p>
        </aside>
      </form>
    </>
  );
}

import { NavLink, Route, Routes } from 'react-router-dom';
import { useApp } from '../state/app';
import Crud from './Crud';
import { AuditAdmin, Dashboard, EnrollmentsAdmin, OrdersAdmin, PaymentsAdmin, QuoteAdminDetail, QuotesAdmin, SettingsAdmin, UsersAdmin } from './Modules';
import { LEVELS, fmtPi } from '../lib/format';

const ADMIN_TABS: [string, string][] = [
  ['', 'Tableau de bord'], ['quotes', 'Devis'], ['orders', 'Commandes'], ['enrollments', 'Inscriptions'], ['courses', 'Formations'], ['products', 'Produits'],
  ['categories', 'Catégories'], ['services', 'Prestations'], ['payments', 'Paiements'], ['users', 'Utilisateurs'], ['testimonials', 'Témoignages'], ['settings', 'Paramètres'], ['promotions', 'Carrousel et offres'], ['audit', 'Journal'],
];
const TRAINER_TABS = ['courses', 'enrollments'];

const IMG = { key: 'images', label: 'Photos (la première est la photo principale)', type: 'images' as const };

export default function Admin() {
  const { user } = useApp();
  if (user?.role !== 'admin' && user?.role !== 'trainer') {
    return <div data-no-i18n className="container-x py-16 text-center"><h1 className="font-display text-2xl">Accès réservé</h1><p className="mt-2 text-bark-500">Cet espace est réservé à l'équipe de l'atelier.</p></div>;
  }
  const isAdmin = user.role === 'admin';
  const tabs = ADMIN_TABS.filter(([k]) => isAdmin || TRAINER_TABS.includes(k));
  return (
    <div data-no-i18n className="container-x pb-12 pt-6">
      <h1 className="mb-3 font-display text-2xl sm:text-3xl">Administration</h1>
      <div className="-mx-4 mb-5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div className="flex gap-2 pb-1">
          {tabs.map(([k, l]) => (
            <NavLink key={k} to={k ? `/admin/${k}` : '/admin'} end={!k} className={({ isActive }) => `whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ${isActive ? 'bg-indigo-800 text-linen-50' : 'border border-linen-300 bg-white text-bark-700'}`}>{l}</NavLink>
          ))}
        </div>
      </div>
      <Routes>
        <Route index element={isAdmin ? <Dashboard /> : <EnrollmentsAdmin />} />
        <Route path="enrollments" element={<EnrollmentsAdmin />} />
        <Route path="courses" element={
          <Crud title="Formations" path="/courses" titleKey="title" addLabel="Nouvelle formation"
            defaults={{ title: '', description: '', program: '', level: 'beginner', duration: '', pricePi: 0, location: '', trainerName: '', seats: 10, conditions: '', images: [], published: false, categoryId: '', trainerId: '' }}
            subtitle={(r) => `${LEVELS[r.level]} · ${r.pricePi ? fmtPi(r.pricePi) : 'Gratuit'} · ${r.enrolled}/${r.seats} inscrits`}
            fields={[
              { key: 'title', label: 'Titre', type: 'text' },
              { key: 'categoryId', label: 'Catégorie', type: 'select', categories: 'course', nullable: true },
              { key: 'description', label: 'Description', type: 'textarea' }, { key: 'program', label: 'Programme', type: 'textarea' },
              { key: 'level', label: 'Niveau', type: 'select', options: [['beginner', 'Débutant'], ['intermediate', 'Intermédiaire'], ['advanced', 'Avancé']] },
              { key: 'duration', label: 'Durée', type: 'text' }, { key: 'pricePi', label: 'Tarif en π (0 = gratuit)', type: 'number' },
              { key: 'location', label: 'Localisation', type: 'text' }, { key: 'seats', label: 'Places disponibles', type: 'number', int: true },
              { key: 'trainerName', label: 'Nom du formateur', type: 'text', adminOnly: true },
              { key: 'trainerId', label: 'Compte formateur (gère les inscriptions)', type: 'select', trainers: true, nullable: true, adminOnly: true },
              { key: 'conditions', label: 'Conditions d\'inscription', type: 'textarea' }, IMG,
              { key: 'published', label: 'Publié', type: 'bool' },
            ]} />} />
        {isAdmin && <>
          <Route path="products" element={
            <Crud title="Produits" path="/products" titleKey="name" addLabel="Nouveau produit"
              defaults={{ name: '', description: '', characteristics: '', pricePi: '', availability: 'in_stock', stockQty: 1, leadTimeDays: '', images: [], sellerName: '', published: false, categoryId: '' }}
              subtitle={(r) => `${fmtPi(r.pricePi)} · ${r.availability === 'made_to_order' ? 'sur commande' : `stock ${r.stockQty}`} · ${r.categoryName || 'sans catégorie'}`}
              fields={[
                { key: 'name', label: 'Nom du produit', type: 'text' },
                { key: 'categoryId', label: 'Catégorie', type: 'select', categories: 'product', nullable: true },
                { key: 'pricePi', label: 'Prix en π', type: 'number' },
                { key: 'availability', label: 'Disponibilité', type: 'select', options: [['in_stock', 'Disponible immédiatement'], ['made_to_order', 'Fabriqué sur commande']] },
                { key: 'stockQty', label: 'Quantité disponible', type: 'number', int: true, hint: 'Ignorée pour les produits sur commande.' },
                { key: 'leadTimeDays', label: 'Délai de fabrication (jours)', type: 'number', int: true, nullable: true },
                { key: 'description', label: 'Description détaillée', type: 'textarea' }, { key: 'characteristics', label: 'Dimensions / caractéristiques', type: 'textarea' },
                { key: 'sellerName', label: 'Vendeur', type: 'text' }, IMG, { key: 'published', label: 'Publié', type: 'bool' },
              ]} />} />
          <Route path="categories" element={
            <Crud title="Catégories" path="/categories" titleKey="name" noImage togglePublish={false} addLabel="Nouvelle catégorie"
              defaults={{ type: 'product', name: '', sortOrder: 0 }} subtitle={(r) => (r.type === 'product' ? 'Boutique' : 'Formations')}
              fields={[{ key: 'type', label: 'Type', type: 'select', options: [['product', 'Boutique'], ['course', 'Formations']] }, { key: 'name', label: 'Nom', type: 'text' }, { key: 'sortOrder', label: 'Ordre d\'affichage', type: 'number', int: true }]} />} />
          <Route path="services" element={
            <Crud title="Prestations" path="/services" titleKey="title" addLabel="Nouvelle prestation" defaults={{ title: '', description: '', images: [], published: false, sortOrder: 0 }}
              fields={[{ key: 'title', label: 'Titre', type: 'text' }, { key: 'description', label: 'Description', type: 'textarea' }, IMG, { key: 'sortOrder', label: 'Ordre d\'affichage', type: 'number', int: true }, { key: 'published', label: 'Publiée', type: 'bool' }]} />} />
          <Route path="promotions" element={
            <Crud title="Carrousel de l'accueil, offres et actualités" path="/promotions" titleKey="title" addLabel="Nouvelle publication"
              defaults={{ title: '', subtitle: '', kind: 'carousel', images: [], link: '', ctaLabel: '', sortOrder: 0, endsAt: '', published: true }}
              subtitle={(r) => `${{ carousel: 'Carrousel d\'accueil', promo: 'Offre', news: 'Actualité' }[r.kind as string]}${r.endsAt ? ` · jusqu'au ${r.endsAt.slice(0, 10)}` : ''}`}
              fields={[
                { key: 'kind', label: 'Où l\'afficher ?', type: 'select', options: [['carousel', 'Carrousel en haut de l\'accueil'], ['promo', 'Esplanade marketing : offre'], ['news', 'Esplanade marketing : actualité']] },
                { key: 'title', label: 'Titre', type: 'text' }, { key: 'subtitle', label: 'Texte court', type: 'text' },
                { key: 'images', label: 'Image du carrousel (format paysage 16:9 conseillé)', type: 'images' },
                { key: 'link', label: 'Lien du bouton', type: 'text', nullable: true, hint: 'Page interne (/shop, /learn, /services, /marketing) ou lien https://…' },
                { key: 'ctaLabel', label: 'Texte du bouton', type: 'text' }, { key: 'sortOrder', label: 'Ordre (petit = en premier)', type: 'number', int: true },
                { key: 'endsAt', label: 'Fin de l\'offre (facultatif)', type: 'date', nullable: true }, { key: 'published', label: 'Publié', type: 'bool' },
              ]} />} />
          <Route path="testimonials" element={
            <Crud title="Témoignages" path="/testimonials" titleKey="author" noImage addLabel="Nouveau témoignage" defaults={{ author: '', text: '', rating: 5, published: true }} subtitle={(r) => r.text}
              fields={[{ key: 'author', label: 'Auteur', type: 'text' }, { key: 'text', label: 'Témoignage', type: 'textarea' }, { key: 'rating', label: 'Note (1 à 5)', type: 'number', int: true }, { key: 'published', label: 'Publié', type: 'bool' }]} />} />
          <Route path="quotes" element={<QuotesAdmin />} />
          <Route path="quotes/:id" element={<QuoteAdminDetail />} />
          <Route path="orders" element={<OrdersAdmin />} />
          <Route path="payments" element={<PaymentsAdmin />} />
          <Route path="users" element={<UsersAdmin />} />
          <Route path="settings" element={<SettingsAdmin />} />
          <Route path="audit" element={<AuditAdmin />} />
        </>}
      </Routes>
    </div>
  );
}

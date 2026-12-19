import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../state/app';

function Page({ title, children }: { title: string; children: ReactNode }) {
  const { settings } = useApp();
  return (
    <div className="container-x max-w-3xl py-8">
      <h1 className="font-display text-3xl text-indigo-900">{title}</h1>
      <p className="mt-1 text-sm text-bark-500">{settings.appName} · Dernière mise à jour : 19 décembre 2026</p>
      <div className="mt-6 space-y-5 text-[15px] leading-relaxed text-bark-700 [&_h2]:mb-1 [&_h2]:font-display [&_h2]:text-xl [&_h2]:text-indigo-900 [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </div>
      <p className="mt-8 text-sm">
        <Link to="/confidentialite" className="text-indigo-700 underline">Confidentialité</Link> ·{' '}
        <Link to="/conditions" className="text-indigo-700 underline">Conditions d'utilisation</Link>
      </p>
    </div>
  );
}

function Contact() {
  const { settings } = useApp();
  const parts = [settings.contactEmail, settings.contactPhone, settings.whatsapp && `WhatsApp ${settings.whatsapp}`].filter(Boolean);
  return <>{parts.length ? parts.join(' · ') : 'via une demande de devis dans l\'application'}</>;
}

export function Privacy() {
  const { settings } = useApp();
  return (
    <Page title="Politique de confidentialité">
      <p>Cette politique explique quelles informations {settings.appName} collecte, pourquoi, et comment elles sont protégées.</p>
      <section><h2>Informations collectées</h2>
        <ul>
          <li>Votre identifiant et nom d'utilisateur Pi, reçus lors de la connexion avec Pi Network. Nous ne recevons jamais votre phrase secrète ni votre clé secrète.</li>
          <li>Les informations de livraison que vous saisissez : nom, téléphone, département, commune, quartier, adresse, point de repère et, si vous le choisissez, votre position GPS.</li>
          <li>Vos commandes, demandes de devis, inscriptions aux formations, messages échangés avec nous et fichiers que vous envoyez.</li>
          <li>Les références de vos paiements en Pi (montant, identifiant de paiement et de transaction).</li>
        </ul></section>
      <section><h2>Utilisation</h2>
        <p>Ces informations servent uniquement à vous connecter, traiter et livrer vos commandes, établir vos devis, gérer vos formations, vous envoyer des notifications dans l'application et prévenir la fraude.</p></section>
      <section><h2>Partage</h2>
        <p>Nous ne vendons pas vos données. Vos informations de livraison ne sont visibles que de l'équipe qui prépare et livre votre commande. Les paiements sont traités par Pi Network, soumis à ses propres règles. L'application est hébergée chez Render, et la base de données chez Supabase.</p></section>
      <section><h2>Conservation et sécurité</h2>
        <p>Les données sont conservées tant que votre compte est actif et que la gestion des commandes et des paiements l'exige. Les échanges sont chiffrés (HTTPS) et l'accès à l'administration est réservé aux personnes autorisées.</p></section>
      <section><h2>Vos droits</h2>
        <p>Vous pouvez demander l'accès, la correction ou la suppression de vos données. Écrivez-nous : <Contact />.</p></section>
    </Page>
  );
}

export function Terms() {
  const { settings } = useApp();
  return (
    <Page title="Conditions d'utilisation">
      <p>En utilisant {settings.appName}, vous acceptez les conditions suivantes.</p>
      <section><h2>Le service</h2>
        <p>L'application présente des produits de tissage et de tricotage, des prestations sur devis et des formations. La connexion et les paiements se font avec Pi Network.</p></section>
      <section><h2>Paiements en Pi</h2>
        <ul>
          <li>Les prix sont affichés en Pi. Le montant à payer est toujours fixé par nos serveurs.</li>
          <li>Un produit, une formation ou une prestation n'est confirmé qu'après la confirmation du paiement par Pi Network.</li>
          <li>Pendant la phase de test, les paiements sont faits sur le réseau de test de Pi, sans valeur réelle.</li>
          <li>Les paiements sont définitifs. Un remboursement éventuel est étudié au cas par cas et traité manuellement.</li>
        </ul></section>
      <section><h2>Commandes et livraison</h2>
        <p>Les produits sont livrés au Bénin à l'adresse que vous indiquez. Vous devez fournir des informations exactes. Une commande non payée dans le délai indiqué est annulée.</p></section>
      <section><h2>Devis</h2>
        <p>La demande de devis est payante, au tarif affiché avant le paiement. Le prestataire vous envoie ensuite un prix. Vous pouvez l'accepter et payer, ou le refuser. La mission est programmée après confirmation du paiement.</p></section>
      <section><h2>Formations</h2>
        <p>L'accès à une formation est ouvert après confirmation du paiement et reste personnel.</p></section>
      <section><h2>Votre compte</h2>
        <p>Vous êtes responsable de l'usage de votre compte Pi. Nous pouvons suspendre un compte en cas de fraude ou d'abus.</p></section>
      <section><h2>Contact</h2>
        <p>Pour toute question : <Contact />.</p></section>
    </Page>
  );
}

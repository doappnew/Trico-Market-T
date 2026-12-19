// Catalogue de départ : chaque produit, prestation, formation et bannière a sa photo (web/public/catalogue).
// Chargé automatiquement une seule fois au premier démarrage (voir index.js). Tout se modifie ensuite depuis Administration :
// photos, prix, textes, nouveaux produits. Rien n'est jamais rechargé par-dessus vos modifications.
import { q } from './pool.js';
import { slugify } from '../lib/http.js';

const img = (...names) => JSON.stringify(names.map((n) => `/catalogue/${n}.jpg`));

const PRODUCT_CATS = ['Pagnes et étoffes', 'Vêtements', 'Pulls et tricots', 'Écharpes et étoles', 'Décoration d\'intérieur'];
const COURSE_CATS = ['Initiation au tissage', 'Tissage traditionnel', 'Initiation au tricotage', 'Création textile personnalisée'];

// [nom, catégorie, prix π, disponibilité, stock, délai (jours), description, caractéristiques, photos]
export const PRODUCTS = [
  ['Pagne tissé en bandes', 'Pagnes et étoffes', 25, 'made_to_order', 0, 21, 'Bandes de coton tissées à motifs géométriques, assemblées en pagne. Couleurs et motifs au choix sur commande.', 'Couleurs et dimensions : nous consulter', ['pagnes-bandes-tissees']],
  ['Pagnes rayés tissés', 'Pagnes et étoffes', 22, 'in_stock', 8, null, 'Pagnes tissés à rayures, en larges gammes de couleurs, prêts à être cousus ou portés.', 'Choisissez votre coloris à la commande', ['pagnes-rayes-empiles']],
  ['Kanvô', 'Pagnes et étoffes', 20, 'in_stock', 6, null, 'Le kanvô, pagne tissé aux grandes rayures, très prisé pour les tenues de cérémonie.', 'Coloris disponibles : voir photo', ['kanvo']],
  ['Kente jaune et vert', 'Pagnes et étoffes', 28, 'in_stock', 4, null, 'Étoffe kente aux motifs géométriques jaune, vert, rouge et bleu.', 'Motifs et dimensions : nous consulter', ['kente-jaune']],
  ['Poncho tissé vert et bordeaux', 'Vêtements', 35, 'made_to_order', 0, 14, 'Haut ample tissé dans des tons vert olive et bordeaux, coupe large et confortable.', 'Taille unique, coloris sur commande', ['poncho-tisse-vert']],
  ['Chemise tissée crème', 'Vêtements', 30, 'made_to_order', 0, 14, 'Chemise à col montant, tissu tissé de teinte crème, boutons discrets.', 'Tailles sur mesure', ['chemise-tissee-creme']],
  ['Cape tissée rayée', 'Vêtements', 32, 'made_to_order', 0, 14, 'Cape tissée à rayures cuivrées, coupe ample, fermeture à boutons.', 'Taille unique', ['cape-tissee-rayee', 'collection-vetements-tisses']],
  ['Veste tissée bleue rayée', 'Vêtements', 40, 'made_to_order', 0, 21, 'Veste tissée à fines rayures bleues, poche plaquée et franges en bas de manche.', 'Tailles sur mesure', ['veste-tissee-bleue']],
  ['Pull bébé tricoté rayé', 'Pulls et tricots', 12, 'in_stock', 5, null, 'Pull de bébé tricoté en point texturé, rayures bleu marine, boutons sur le côté.', 'Tailles naissance à 12 mois', ['pull-bebe-raye']],
  ['Écharpe tissée multicolore', 'Écharpes et étoles', 15, 'in_stock', 4, null, 'Longue écharpe tissée à bandes de couleurs et franges.', 'Longueur environ 180 cm', ['echarpe-multicolore']],
  ['Étole tissée turquoise', 'Écharpes et étoles', 18, 'in_stock', 3, null, 'Grande étole tissée turquoise rehaussée de bandes orange et rouge, finitions à franges.', 'Se porte en étole ou en écharpe', ['etole-turquoise', 'etole-turquoise-2']],
  ['Sets de table en fibres naturelles', 'Décoration d\'intérieur', 8, 'in_stock', 10, null, 'Sets de table ronds en fibres tressées, motif spirale.', 'Lot de 4', ['sets-de-table']],
  ['Chemin de table en bambou', 'Décoration d\'intérieur', 7, 'in_stock', 8, null, 'Chemin de table en lattes de bambou, à enrouler pour le ranger.', 'Longueur : nous consulter', ['chemin-de-table']],
  ['Housses de coussin tissées', 'Décoration d\'intérieur', 10, 'in_stock', 12, null, 'Housses de coussin tissées à motif en chevrons, quatre coloris.', 'Coloris : beige, rose, gris, bleu', ['coussins-tisses']],
];

// [titre, description, photos]
export const SERVICES = [
  ['Tissage sur mesure', 'Une pièce tissée à vos dimensions, couleurs et motifs : pagne, étole, couverture, tenue.', ['metier-a-tisser']],
  ['Tricotage sur mesure', 'Pulls, gilets et vêtements d\'enfant tricotés à vos mesures, dans la laine et les couleurs de votre choix.', ['pull-bebe-raye']],
  ['Confection et création de vêtements', 'De votre idée au vêtement fini : croquis, choix du tissu, prise de mesures, couture.', ['croquis-creation']],
  ['Tenues de groupe et cérémonies', 'Tenues assorties pour familles, associations, mariages et fêtes, dans le tissu de votre choix.', ['boutique-pagnes']],
  ['Retouches et personnalisation', 'Ajustements, réparations et personnalisation de vos vêtements et pièces textiles.', ['atelier-couture']],
  ['Commandes en gros', 'Séries de pagnes et d\'étoffes pour boutiques, revendeurs et événements.', ['pagnes-rayes-empiles']],
  ['Décoration d\'intérieur sur mesure', 'Coussins, chemins de table, rideaux et tapis réalisés selon vos dimensions et vos couleurs.', ['coussins-tisses']],
];

// [titre, catégorie, niveau, durée, prix π, lieu, places, description, programme, conditions, photos]
export const COURSES = [
  ['Découvrir le tissage : premier métier à tisser', 'Initiation au tissage', 'beginner', '3 jours', 12, 'Atelier principal', 8,
    'Vous montez votre première chaîne et tissez une pièce simple de A à Z.', 'Jour 1 : fils, matières, montage de la chaîne\nJour 2 : armures de base\nJour 3 : finitions et lisières', 'Aucun prérequis. Matériel fourni.', ['metier-a-tisser']],
  ['Tissage traditionnel en bandes', 'Tissage traditionnel', 'intermediate', '2 semaines', 35, 'Atelier principal', 6,
    'Tissage de bandes, motifs et symboles traditionnels, puis assemblage en pagne.', 'Semaine 1 : préparation des fils, motifs\nSemaine 2 : tissage et assemblage', 'Savoir monter une chaîne.', ['pagnes-bandes-tissees']],
  ['Tricot : vos premières mailles', 'Initiation au tricotage', 'beginner', '2 jours', 0, 'En atelier', 12,
    'Montage des mailles, point mousse, jersey, rabattage. Repartez avec votre première pièce.', 'Montage · Mailles endroit et envers · Rabattage', 'Formation gratuite, inscription à confirmer.', ['pull-bebe-raye']],
  ['Couture et création de vêtements', 'Création textile personnalisée', 'intermediate', '4 semaines', 40, 'En atelier', 6,
    'Prendre ses mesures, dessiner un modèle, tracer le patron et coudre un vêtement complet.', 'Mesures · Croquis et patron · Coupe · Assemblage et finitions', 'Aucun prérequis. Machine à coudre fournie sur place.', ['atelier-couture', 'croquis-creation']],
];

// [titre, sous-titre, type, photos, lien, bouton]
export const PROMOS = [
  ['Pagnes et étoffes tissés', 'Bandes tissées, kente, kanvô et rayures', 'carousel', ['pagnes-bandes-tissees'], '/shop', 'Visiter la boutique'],
  ['Tissage sur mesure', 'Votre pièce, vos couleurs, vos motifs', 'carousel', ['metier-a-tisser'], '/services', 'Demander un devis'],
  ['Apprenez le tissage et le tricot', 'Des formations pour débutants et confirmés', 'carousel', ['atelier-couture'], '/learn', 'Voir les formations'],
  ['Kanvô et pagnes tissés', 'Les grands classiques pour vos cérémonies', 'carousel', ['kanvo'], '/shop', 'Voir les pagnes'],
  ['Tricot pour toute la famille', 'Pulls et vêtements tricotés', 'carousel', ['pull-bebe-raye'], '/shop', 'Découvrir'],
  ['Collection de vêtements tissés', 'Ponchos, chemises et vestes tissés', 'promo', ['collection-vetements-tisses'], '/shop', 'Voir la collection'],
  ['Décoration d\'intérieur', 'Coussins, sets de table, chemins de table', 'promo', ['coussins-tisses'], '/shop', 'Voir la décoration'],
  ['Inscriptions aux formations', 'Tissage, tricot, couture : réservez votre place', 'news', ['kente-jaune'], '/learn', 'S\'inscrire'],
];

export async function seedCatalogue() {
  const { rows: [done] } = await q("SELECT 1 FROM settings WHERE key = 'catalogueSeeded'");
  if (done) return false;
  const { rows: [{ n }] } = await q('SELECT (SELECT COUNT(*) FROM products) + (SELECT COUNT(*) FROM services) + (SELECT COUNT(*) FROM courses) + (SELECT COUNT(*) FROM promotions) AS n');
  if (Number(n) === 0) {
    const cat = {};
    let i = 0;
    for (const [type, list] of [['product', PRODUCT_CATS], ['course', COURSE_CATS]]) {
      for (const name of list) {
        const { rows: [r] } = await q('INSERT INTO categories (type, slug, name, sort_order) VALUES ($1,$2,$3,$4) ON CONFLICT (type, slug) DO UPDATE SET name = EXCLUDED.name RETURNING id', [type, slugify(name), name, i++]);
        cat[`${type}:${name}`] = r.id;
      }
    }
    for (const [name, c, price, av, stock, lead, desc, carac, photos] of PRODUCTS) {
      await q(`INSERT INTO products (slug, name, category_id, price_pi, availability, stock_qty, lead_time_days, description, characteristics, images, seller_name, published)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'Atelier',true) ON CONFLICT (slug) DO NOTHING`,
        [slugify(name), name, cat[`product:${c}`], price, av, stock, lead, desc, carac, img(...photos)]);
    }
    let order = 1;
    for (const [title, desc, photos] of SERVICES) {
      await q('INSERT INTO services (slug, title, description, images, sort_order, published) VALUES ($1,$2,$3,$4,$5,true) ON CONFLICT (slug) DO NOTHING', [slugify(title), title, desc, img(...photos), order++]);
    }
    for (const [title, c, level, duration, price, location, seats, desc, program, cond, photos] of COURSES) {
      await q(`INSERT INTO courses (slug, title, category_id, level, duration, price_pi, location, seats, description, program, conditions, images, trainer_name, published)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'Équipe de l''atelier',true) ON CONFLICT (slug) DO NOTHING`,
        [slugify(title), title, cat[`course:${c}`], level, duration, price, location, seats, desc, program, cond, img(...photos)]);
    }
    order = 1;
    for (const [title, subtitle, kind, photos, link, cta] of PROMOS) {
      await q('INSERT INTO promotions (title, subtitle, kind, images, link, cta_label, sort_order, published) VALUES ($1,$2,$3,$4,$5,$6,$7,true)', [title, subtitle, kind, img(...photos), link, cta, order++]);
    }
    console.log('Catalogue de départ créé (produits, prestations, formations, bannières).');
  }
  await q("INSERT INTO settings (key, value) VALUES ('catalogueSeeded', 'true'::jsonb) ON CONFLICT (key) DO NOTHING");
  return true;
}

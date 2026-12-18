// Catalogue de démonstration (facultatif) : `npm run seed`. N'écrase rien si des données existent déjà.
// Les images sont laissées vides : l'interface affiche des motifs tissés générés ; ajoutez vos vraies photos depuis l'administration.
import { fileURLToPath } from 'node:url';
import { pool, q } from './pool.js';
import { migrate } from './migrate.js';
import { slugify } from '../lib/http.js';

const productCats = ['Tissus artisanaux', 'Pagnes et étoffes', 'Vêtements', 'Pulls', 'Écharpes', 'Bonnets', 'Sacs', 'Accessoires', 'Articles décoratifs', 'Produits personnalisés'];
const courseCats = ['Initiation au tissage', 'Tissage traditionnel', 'Techniques avancées de tissage', 'Initiation au tricotage', 'Tricotage avancé', 'Fabrication d\'accessoires', 'Création textile personnalisée'];

export async function seed() {
  const { rows: [{ n }] } = await q('SELECT COUNT(*)::int AS n FROM categories');
  if (n > 0) { console.log('Données déjà présentes : seed ignoré.'); return; }
  const cat = {};
  let i = 0;
  for (const [type, list] of [['product', productCats], ['course', courseCats]]) {
    for (const name of list) {
      const { rows: [r] } = await q('INSERT INTO categories (type, slug, name, sort_order) VALUES ($1,$2,$3,$4) RETURNING id', [type, slugify(name), name, i++]);
      cat[name] = r.id;
    }
  }
  const course = (title, c, level, duration, price, location, seats, description, program, conditions) =>
    q(`INSERT INTO courses (slug, title, category_id, level, duration, price_pi, location, seats, description, program, conditions, trainer_name, published)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'Équipe de l''atelier',true)`,
      [slugify(title), title, cat[c], level, duration, price, location, seats, description, program, conditions]);
  await course('Découvrir le tissage : premier métier à tisser', 'Initiation au tissage', 'beginner', '3 jours', 12, 'Atelier principal', 8,
    'Vous montez votre première chaîne et tissez une pièce simple de A à Z.', 'Jour 1 : fils, matières, montage de la chaîne\nJour 2 : armures de base\nJour 3 : finitions et lisières', 'Aucun prérequis. Matériel fourni.');
  await course('Tissage traditionnel en bandes', 'Tissage traditionnel', 'intermediate', '2 semaines', 35, 'Atelier principal', 6,
    'Techniques de tissage en bandes cousues, motifs et symboles traditionnels.', 'Semaine 1 : préparation des fils, motifs\nSemaine 2 : tissage, assemblage', 'Savoir monter une chaîne.');
  await course('Tricot : vos premières mailles', 'Initiation au tricotage', 'beginner', '2 jours', 0, 'En atelier', 12,
    'Montage des mailles, point mousse, jersey, rabattage. Repartez avec une écharpe.', 'Montage · Mailles endroit/envers · Rabattage', 'Formation gratuite, inscription à confirmer.');
  await course('Pulls et vêtements tricotés', 'Tricotage avancé', 'advanced', '4 semaines', 40, 'En atelier', 6,
    'Prendre ses mesures, lire un patron, tricoter un pull complet.', 'Mesures · Diminutions/augmentations · Montage', 'Maîtriser le jersey et les côtes.');
  const product = (name, c, price, av, stock, lead, desc, carac) =>
    q(`INSERT INTO products (slug, name, category_id, price_pi, availability, stock_qty, lead_time_days, description, characteristics, seller_name, published)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'Atelier',true)`, [slugify(name), name, cat[c], price, av, stock, lead, desc, carac]);
  await product('Écharpe en laine tissée main', 'Écharpes', 6, 'in_stock', 10, null, 'Écharpe chaude, tissée sur métier à main.', 'Laine · 180 × 25 cm');
  await product('Bonnet côtelé', 'Bonnets', 3, 'in_stock', 15, null, 'Bonnet tricoté, souple et chaud.', 'Laine mélangée · taille unique');
  await product('Pagne tissé en bandes', 'Pagnes et étoffes', 25, 'made_to_order', 0, 21, 'Pagne en bandes de coton tissées, motifs au choix.', 'Coton · 2 × 1,2 m');
  await product('Pull jacquard sur mesure', 'Pulls', 30, 'made_to_order', 0, 30, 'Pull tricoté à vos mesures.', 'Laine · tailles XS à XL');
  await product('Sac cabas tissé', 'Sacs', 9, 'in_stock', 6, null, 'Sac solide en fils naturels.', 'Coton · 35 × 40 cm');
  const service = (title, desc, order) => q('INSERT INTO services (slug, title, description, sort_order, published) VALUES ($1,$2,$3,$4,true)', [slugify(title), title, desc, order]);
  await service('Tissage personnalisé', 'Une pièce tissée à vos dimensions, couleurs et motifs.', 1);
  await service('Tricotage sur mesure', 'Pulls, gilets, accessoires tricotés à vos mesures.', 2);
  await service('Commandes en gros', 'Séries pour boutiques, événements, uniformes.', 3);
  await service('Réparation et personnalisation', 'Nous reprenons et transformons vos pièces textiles.', 4);
  await q(`INSERT INTO testimonials (author, text, rating, published) VALUES ('Exemple (à remplacer)', 'Texte d''exemple : remplacez-le par un vrai témoignage depuis l''administration.', 5, false)`);
  console.log('Catalogue de démonstration créé.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  migrate().then(seed).then(() => pool.end()).catch((e) => { console.error(e); process.exit(1); });
}

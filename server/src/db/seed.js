// Catalogue de départ (avec photos) : `npm run seed`. Normalement inutile, il se charge seul au premier démarrage.
import { fileURLToPath } from 'node:url';
import { pool } from './pool.js';
import { migrate } from './migrate.js';
import { seedCatalogue } from './catalogue.js';

export const seed = seedCatalogue;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  migrate().then(seedCatalogue).then((r) => { console.log(r ? 'Terminé.' : 'Déjà chargé : rien à faire.'); return pool.end(); }).catch((e) => { console.error(e); process.exit(1); });
}

import { createApp } from './app.js';
import { config } from './config.js';
import { migrate } from './db/migrate.js';
import { startSweeper } from './lib/sweeper.js';
import { seedCatalogue } from './db/catalogue.js';

await migrate();
try { await seedCatalogue(); } catch (e) { console.error('Catalogue de départ non chargé :', e.message); }
if (!config.piApiKey) console.warn('[pi] PI_API_KEY absente : la connexion fonctionne, mais les paiements seront refusés tant qu\'elle n\'est pas configurée.');
createApp().listen(config.port, () => console.log(`Serveur prêt sur le port ${config.port} (${config.isProd ? 'production' : 'développement'}, Pi ${config.piNetwork})`));
startSweeper();

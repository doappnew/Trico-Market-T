import { createApp } from './app.js';
import { config } from './config.js';
import { migrate } from './db/migrate.js';
import { startSweeper } from './lib/sweeper.js';
import { seedCatalogue } from './db/catalogue.js';
import { startTestReceiveRecovery } from './modules/testReceive.js'; // TEST-RECEIVE (testnet)

await migrate();
// RENAME_APP : remplace l'ancien nom par défaut s'il est enregistré dans les paramètres
try { const { q } = await import('./db/pool.js'); await q(`UPDATE settings SET value = to_jsonb($1::text) WHERE key = 'appName' AND value IN ('"TRICO-TISSAGE (T-2B)"'::jsonb, '"Tricot Market"'::jsonb)`, ["MÉTIERS-COMMERCE ET FOURNITURES DE PAGNES TISSÉS-TRICOTÉS/ B-B"]); } catch (e) { console.error('Renommage ignoré :', e.message); }
try { await seedCatalogue(); } catch (e) { console.error('Catalogue de départ non chargé :', e.message); }
if (!config.piApiKey) console.warn('[pi] PI_API_KEY absente : la connexion fonctionne, mais les paiements seront refusés tant qu\'elle n\'est pas configurée.');
startTestReceiveRecovery(); // TEST-RECEIVE (testnet)
createApp().listen(config.port, () => console.log(`Serveur prêt sur le port ${config.port} (${config.isProd ? 'production' : 'développement'}, Pi ${config.piNetwork})`));
startSweeper();

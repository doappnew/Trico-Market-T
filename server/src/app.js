import express from 'express';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { errorHandler } from './lib/http.js';
import { optionalAuth, requireAuth } from './lib/auth.js';
import { authRouter, meRouter } from './modules/auth.js';
import { catalogRouter, favoritesRouter } from './modules/catalog.js';
import { settingsRouter } from './modules/settings.js';
import { enrollmentsRouter } from './modules/learning.js';
import { ordersRouter } from './modules/orders.js';
import { quotesRouter } from './modules/quotes.js';
import { paymentsRouter } from './modules/payments.js';
import { notificationsRouter, messagesRouter, uploadsRouter, filesRouter } from './modules/social.js';
import { adminRouter } from './modules/admin.js';
import { testReceiveRouter } from './modules/testReceive.js'; // TEST-RECEIVE (testnet)

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet({
    // Le SDK Pi est chargé depuis sdk.minepi.com ; l'app peut être ouverte dans le Pi Browser ou son bac à sable (iframe).
    contentSecurityPolicy: config.disableCsp ? false : {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://sdk.minepi.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        connectSrc: ["'self'", 'https://api.minepi.com', 'https://sdk.minepi.com'],
        frameSrc: ["'self'", 'https://sdk.minepi.com', 'https://*.minepi.com'],
        frameAncestors: ["'self'", 'https://*.minepi.com', 'https://*.pinet.com'],
        objectSrc: ["'none'"], baseUri: ["'self'"], formAction: ["'self'"],
      },
    },
    frameguard: false, // remplacé par frame-ancestors (le Pi Browser peut intégrer l'app)
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: false, // le Pi Browser doit pouvoir échanger avec la fenêtre de connexion Pi
    originAgentCluster: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }));
  app.use(compression());
  app.use(express.json({ limit: '200kb' }));

  const limiter = (windowMs, limit) => rateLimit({ windowMs, limit, standardHeaders: true, legacyHeaders: false, message: { error: 'Trop de requêtes, patientez un instant.' } });
  app.use('/api', limiter(60_000, 400));
  app.use('/api/auth', limiter(60_000, 30));
  app.use('/api/payments', limiter(60_000, 60));
  app.use('/api/uploads', limiter(10 * 60_000, 40));
  app.use('/api/messages', limiter(60_000, 40));

  app.get('/api/health', (_req, res) => res.json({ ok: true, network: config.piNetwork, piConfigured: !!config.piApiKey }));

  app.use('/api/auth', authRouter);
  app.use('/api/me', meRouter);
  app.use('/api/settings', settingsRouter);
  // Sans connexion Pi, aucune donnée du catalogue n'est servie (en plus de la page de bienvenue côté application).
  const CATALOGUE = /^\/(categories|courses|products|services|promotions|testimonials)(\/|$)/;
  app.use('/api', (req, res, next) => (CATALOGUE.test(req.path) ? requireAuth(req, res, next) : next()));
  app.use('/api', catalogRouter);
  app.use('/api/favorites', favoritesRouter);
  app.use('/api/enrollments', enrollmentsRouter);
  app.use('/api/orders', ordersRouter);
  app.use('/api/quotes', quotesRouter);
  app.use('/api/payments', paymentsRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/messages', messagesRouter);
  app.use('/api/uploads', uploadsRouter);
  app.use('/api/files', filesRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/test-receive', testReceiveRouter()); // TEST-RECEIVE (testnet)
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Route inconnue.' }));

  // Validation de domaine Pi Developer Portal
  app.get('/validation-key.txt', (_req, res) => {
    const file = path.join(config.webDist, 'validation-key.txt');
    if (config.piValidationKey) return res.type('text/plain').send(config.piValidationKey);
    if (fs.existsSync(file)) return res.type('text/plain').sendFile(file);
    res.status(404).type('text/plain').send('Définissez PI_VALIDATION_KEY.');
  });

  // Interface web (build Vite) + repli SPA
  if (fs.existsSync(path.join(config.webDist, 'index.html'))) {
    app.use(express.static(config.webDist, { maxAge: '1h', setHeaders: (res, p) => { if (p.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache'); } }));
    app.get('*', (_req, res) => res.sendFile(path.join(config.webDist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}

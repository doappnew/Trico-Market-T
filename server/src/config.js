import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = process.env;
const isProd = env.NODE_ENV === 'production';

if (isProd && (!env.JWT_SECRET || env.JWT_SECRET.length < 32)) {
  console.error('JWT_SECRET (32 caractères minimum) est obligatoire en production.');
  process.exit(1);
}

export const config = {
  isProd,
  port: Number(env.PORT || 3000),
  databaseUrl: env.DATABASE_URL || 'postgres://atelier:atelier@localhost:5432/atelier',
  databaseSsl: env.DATABASE_SSL === 'true',
  jwtSecret: env.JWT_SECRET || 'dev-only-secret-change-me-dev-only-secret',
  jwtTtl: env.JWT_TTL || '12h',
  // Pi Network : la clé API ne doit exister que côté serveur
  piApiKey: env.PI_API_KEY || '',
  piApiBase: (env.PI_API_BASE || 'https://api.minepi.com').replace(/\/$/, ''),
  // Valeur affichée dans le Developer Portal pour valider le domaine (servie sur /validation-key.txt)
  piValidationKey: env.PI_VALIDATION_KEY || '',
  piNetwork: env.PI_NETWORK || 'testnet', // 'testnet' | 'mainnet' (information affichée, le réseau dépend de l'app Pi)
  adminPiUsernames: (env.ADMIN_PI_USERNAMES || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
  allowDevLogin: !isProd && env.ALLOW_DEV_LOGIN === 'true',
  // La politique CSP stricte peut bloquer la fenêtre de connexion du Pi Browser : désactivée par défaut, activable avec ENABLE_CSP=true.
  disableCsp: env.ENABLE_CSP !== 'true' || env.DISABLE_CSP === 'true',
  maxUploadBytes: Number(env.MAX_UPLOAD_BYTES || 5 * 1024 * 1024),
  unpaidOrderTtlMinutes: Number(env.UNPAID_ORDER_TTL_MINUTES || 120),
  webDist: env.WEB_DIST || path.resolve(here, '../../web/dist'),
};

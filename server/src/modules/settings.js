import { Router } from 'express';
import { q } from '../db/pool.js';
import { wrap } from '../lib/http.js';
import { config } from '../config.js';
import { DEFAULT_SETTINGS } from '../lib/util.js';

export async function getSettings() {
  const { rows } = await q('SELECT key, value FROM settings');
  const s = { ...DEFAULT_SETTINGS };
  for (const r of rows) if (r.key in DEFAULT_SETTINGS && typeof r.value === 'string') s[r.key] = r.value;
  return s;
}

export async function getQuoteFee() {
  const v = Number((await getSettings()).quoteFeePi.replace(',', '.'));
  return Number.isFinite(v) && v > 0 ? Math.round(v * 1e7) / 1e7 : 0;
}

export const settingsRouter = Router();
settingsRouter.get('/public', wrap(async (_req, res) => {
  res.json({ ...(await getSettings()), piNetwork: config.piNetwork });
}));

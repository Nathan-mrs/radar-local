// Configuração lida do .env. (Na Fase 2 isso passa a ser validado com zod.)
import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const num = (v, def) => {
  const n = Number(v);
  return v === undefined || v === '' || Number.isNaN(n) ? def : n;
};
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

const apiKey = (process.env.GOOGLE_PLACES_API_KEY || '').trim();

export const config = {
  root: ROOT,
  dataDir: path.resolve(ROOT, process.env.DATA_DIR || 'data'),
  port: num(process.env.PORT, 3001),
  google: {
    apiKey,
    mode: apiKey ? 'live' : 'demo',
    maxPages: clamp(num(process.env.MAX_PAGES, 1), 1, 3),
  },
  limits: {
    daily: num(process.env.DAILY_REQUEST_LIMIT, 200),
    monthly: num(process.env.MONTHLY_REQUEST_LIMIT, 2000),
  },
  cacheTtlMs: num(process.env.CACHE_TTL_MINUTES, 15) * 60_000,
  sweep: {
    cellKm: clamp(num(process.env.SWEEP_CELL_KM, 2.5), 1, 10),
    maxCells: clamp(num(process.env.SWEEP_MAX_CELLS, 36), 1, 200),
  },
  // Preço em US$ por 1.000 requisições e cota gratuita mensal de cada SKU.
  // Valores de referência da página oficial (nov/2026); confira sempre em
  // https://developers.google.com/maps/billing-and-pricing/pricing
  pricing: {
    busca: { usdPer1000: num(process.env.PRICE_SEARCH_USD, 35), freePerMonth: num(process.env.FREE_SEARCH, 1000), sku: 'Text Search Enterprise' },
    detalhes: { usdPer1000: num(process.env.PRICE_DETAILS_USD, 25), freePerMonth: num(process.env.FREE_DETAILS, 1000), sku: 'Place Details Enterprise + Atmosphere' },
    detalhes_basicos: { usdPer1000: num(process.env.PRICE_BASIC_DETAILS_USD, 17), freePerMonth: num(process.env.FREE_BASIC_DETAILS, 5000), sku: 'Place Details Pro' },
    geocodificacao: { usdPer1000: num(process.env.PRICE_GEOCODE_USD, 5), freePerMonth: num(process.env.FREE_GEOCODE, 10000), sku: 'Place Details Essentials' },
    ids_gratis: { usdPer1000: 0, freePerMonth: Infinity, sku: 'Text Search Essentials (IDs Only)' },
  },
};

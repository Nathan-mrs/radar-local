// Lê e VALIDA o .env no boot (zod). Erro de configuração = mensagem clara e o servidor não sobe.
import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Variável vazia no .env conta como "não definida" (usa o padrão).
const blankToUndef = (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v);
const int = (def, min, max) => z.preprocess(blankToUndef, z.coerce.number().int().min(min).max(max).default(def));
const dec = (def, min, max) => z.preprocess(blankToUndef, z.coerce.number().min(min).max(max).default(def));
const str = () => z.preprocess(blankToUndef, z.string().trim().optional());

export const envSchema = z.object({
  GOOGLE_PLACES_API_KEY: str().refine((v) => !v || /^[A-Za-z0-9_-]{20,}$/.test(v), {
    message: 'parece inválida (copie a chave inteira, sem aspas nem espaços)',
  }),
  PORT: int(3001, 1, 65535),
  MAX_PAGES: int(1, 1, 3),
  DAILY_REQUEST_LIMIT: int(200, 0, 1_000_000),
  MONTHLY_REQUEST_LIMIT: int(2000, 0, 10_000_000),
  CACHE_TTL_MINUTES: dec(15, 0, 60),
  PRICE_SEARCH_USD: dec(35, 0, 1000),
  FREE_SEARCH: int(1000, 0, 10_000_000),
  PRICE_DETAILS_USD: dec(25, 0, 1000),
  FREE_DETAILS: int(1000, 0, 10_000_000),
  PRICE_BASIC_DETAILS_USD: dec(17, 0, 1000),
  FREE_BASIC_DETAILS: int(5000, 0, 10_000_000),
  PRICE_GEOCODE_USD: dec(5, 0, 1000),
  FREE_GEOCODE: int(10000, 0, 10_000_000),
  SWEEP_CELL_KM: dec(2.5, 1, 10),
  SWEEP_MAX_CELLS: int(36, 1, 200),
  DATA_DIR: z.preprocess(blankToUndef, z.string().default('data')),
  APP_PASSWORD: str().refine((v) => !v || v.length >= 8, { message: 'precisa ter pelo menos 8 caracteres' }),
  SESSION_DAYS: int(30, 1, 365),
  COOKIE_SECURE: z.preprocess(blankToUndef, z.enum(['auto', 'true', 'false']).default('auto')),
  LOG_LEVEL: z.preprocess(blankToUndef, z.enum(['silencioso', 'normal', 'detalhado']).default('normal')),
});

/** Converte as variáveis já validadas no objeto de configuração usado pelo app. */
export function buildConfig(env) {
  return {
    root: ROOT,
    dataDir: path.resolve(ROOT, env.DATA_DIR),
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
    google: {
      apiKey: env.GOOGLE_PLACES_API_KEY || '',
      mode: env.GOOGLE_PLACES_API_KEY ? 'live' : 'demo',
      maxPages: env.MAX_PAGES,
    },
    limits: { daily: env.DAILY_REQUEST_LIMIT, monthly: env.MONTHLY_REQUEST_LIMIT },
    cacheTtlMs: env.CACHE_TTL_MINUTES * 60_000,
    sweep: { cellKm: env.SWEEP_CELL_KM, maxCells: env.SWEEP_MAX_CELLS },
    auth: {
      password: env.APP_PASSWORD || '',
      sessionDays: env.SESSION_DAYS,
      cookieSecure: env.COOKIE_SECURE,
    },
    // Preço em US$ por 1.000 requisições e cota gratuita mensal de cada SKU (referência nov/2026).
    // Confira sempre em https://developers.google.com/maps/billing-and-pricing/pricing
    pricing: {
      busca: { usdPer1000: env.PRICE_SEARCH_USD, freePerMonth: env.FREE_SEARCH, sku: 'Text Search Enterprise' },
      detalhes: { usdPer1000: env.PRICE_DETAILS_USD, freePerMonth: env.FREE_DETAILS, sku: 'Place Details Enterprise + Atmosphere' },
      detalhes_basicos: { usdPer1000: env.PRICE_BASIC_DETAILS_USD, freePerMonth: env.FREE_BASIC_DETAILS, sku: 'Place Details Pro' },
      geocodificacao: { usdPer1000: env.PRICE_GEOCODE_USD, freePerMonth: env.FREE_GEOCODE, sku: 'Place Details Essentials' },
      ids_gratis: { usdPer1000: 0, freePerMonth: Infinity, sku: 'Text Search Essentials (IDs Only)' },
    },
  };
}

/** Valida um objeto de ambiente; lança erro listando TODAS as variáveis com problema. */
export function loadConfig(env = process.env) {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  • ${i.path.join('.')}: ${i.message}`);
    const err = new Error(`Configuração inválida no .env:\n${lines.join('\n')}\n\nConfira o .env.example para ver o formato de cada variável.`);
    err.code = 'CONFIG_INVALIDA';
    throw err;
  }
  return buildConfig(parsed.data);
}

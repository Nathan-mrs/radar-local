// Cria todos os serviços a partir da config (injeção de dependências simples).
// Nos testes, passe dbFile ':memory:' e um provider/fetch mockado.
import path from 'node:path';
import { openDb } from './db/index.js';
import { createCache } from './services/cache.js';
import { createUsage } from './services/usage.js';
import { createGooglePlaces } from './services/google/places.js';
import { createDemoProvider } from './services/demo-provider.js';
import { createLeadsService } from './services/leads.js';
import { createSearchesService, createSettingsService, createSqliteUsageStore, importUsageJson } from './services/store.js';
import { createAuth } from './middlewares/auth.js';
import { createLogger } from './middlewares/logger.js';

export function createContainer(config, { dbFile, provider, fetchImpl, log } = {}) {
  log ??= createLogger(config.logLevel);
  const file = dbFile ?? path.join(config.dataDir, 'radar.db');
  const db = openDb(file);

  // Migra o contador da Fase 1 (data/usage.json), se existir.
  if (file !== ':memory:') {
    const n = importUsageJson(db, path.join(config.dataDir, 'usage.json'));
    if (n) log.info(`Contador de uso da Fase 1 migrado para o banco (${n} registros).`);
  }

  const usage = createUsage({ store: createSqliteUsageStore(db), limits: config.limits, pricing: config.pricing });
  provider ??=
    config.google.mode === 'live'
      ? createGooglePlaces({
          apiKey: config.google.apiKey,
          usage,
          cache: createCache({ ttlMs: config.cacheTtlMs }),
          fetchImpl,
          log: (m) => log.warn(m),
        })
      : createDemoProvider();

  return {
    config,
    log,
    db,
    usage,
    provider,
    leads: createLeadsService({ db, provider }),
    searches: createSearchesService({ db }),
    settings: createSettingsService({ db }),
    auth: createAuth(config.auth),
  };
}

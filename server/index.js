// Ponto de entrada: lê a config, monta os serviços e sobe o servidor.
import path from 'node:path';
import { config } from './config.js';
import { createApp } from './app.js';
import { createCache } from './services/cache.js';
import { createUsage, createJsonUsageStore } from './services/usage.js';
import { createGooglePlaces } from './services/google/places.js';
import { createDemoProvider } from './services/demo-provider.js';

const usage = createUsage({
  store: createJsonUsageStore(path.join(config.dataDir, 'usage.json')),
  limits: config.limits,
  pricing: config.pricing,
});

const provider =
  config.google.mode === 'live'
    ? createGooglePlaces({
        apiKey: config.google.apiKey,
        usage,
        cache: createCache({ ttlMs: config.cacheTtlMs }),
        log: (m) => console.warn(m),
      })
    : createDemoProvider();

const app = createApp({ config, provider, usage });

app.listen(config.port, () => {
  const modo = config.google.mode === 'live' ? 'Google Places' : 'DEMO — dados fictícios';
  console.log(`\n  Radar Local rodando em http://localhost:${config.port}  (modo: ${modo})`);
  if (config.google.mode === 'live') {
    console.log(`  Limites: ${config.limits.daily}/dia · ${config.limits.monthly}/mês · cache de ${config.cacheTtlMs / 60_000} min\n`);
  }
});

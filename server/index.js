// Ponto de entrada: valida o .env, monta os serviços e sobe o servidor.
import { loadConfig } from './config.js';
import { createContainer } from './container.js';
import { createApp } from './app.js';

let config;
try {
  config = loadConfig();
} catch (e) {
  console.error(`\n  ✖ ${e.message}\n`);
  process.exit(1);
}

const c = createContainer(config);
const app = createApp(c);

const server = app.listen(config.port, () => {
  const modo = config.google.mode === 'live' ? 'Google Places' : 'DEMO — dados fictícios';
  console.log(`\n  Radar Local rodando em http://localhost:${config.port}  (modo: ${modo})`);
  if (config.google.mode === 'live') {
    console.log(`  Limites: ${config.limits.daily}/dia · ${config.limits.monthly}/mês · cache de ${config.cacheTtlMs / 60_000} min`);
  }
  console.log(`  Banco: ${config.dataDir}  ·  Login: ${config.auth.password ? 'ATIVADO (APP_PASSWORD)' : 'desligado (uso local)'}\n`);
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`\n  ✖ A porta ${config.port} já está em uso. Feche o outro servidor ou mude PORT no .env.\n`);
  else console.error(e);
  process.exit(1);
});

// Fecha o banco direitinho ao parar (Ctrl+C).
const shutdown = () => {
  server.close();
  try {
    c.db.close();
  } catch {
    /* já fechado */
  }
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

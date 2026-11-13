// Rotas HTTP de ponta a ponta, com o provedor DEMO (sem Google, custo zero).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createApp } from '../../server/app.js';
import { createDemoProvider } from '../../server/services/demo-provider.js';
import { createUsage, createMemoryUsageStore } from '../../server/services/usage.js';
import { config } from '../../server/config.js';

let server;
let base;

beforeAll(async () => {
  const usage = createUsage({ store: createMemoryUsageStore(), limits: { daily: 50, monthly: 500 }, pricing: config.pricing });
  const app = createApp({ config: { ...config, root: '/nao-existe' }, provider: createDemoProvider(), usage, log: { error() {} } });
  await new Promise((r) => (server = app.listen(0, r)));
  base = `http://127.0.0.1:${server.address().port}`;
});
afterAll(() => server?.close());

const post = (url, body) => fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

describe('rotas', () => {
  it('GET /api/status traz modo e uso', async () => {
    const d = await (await fetch(`${base}/api/status`)).json();
    expect(d.mode).toBe('demo');
    expect(d.usage.limits).toEqual({ daily: 50, monthly: 500 });
  });

  it('GET /api/health/google explica que está sem chave', async () => {
    const d = await (await fetch(`${base}/api/health/google`)).json();
    expect(d).toMatchObject({ ok: false, code: 'SEM_CHAVE' });
  });

  it('POST /api/search valida a entrada', async () => {
    const r = await post('/api/search', { query: 'ab' });
    expect(r.status).toBe(400);
    expect((await r.json()).code).toBe('BUSCA_CURTA');
  });

  it('POST /api/search devolve negócios', async () => {
    const d = await (await post('/api/search', { query: 'barbearia em Parnaíba' })).json();
    expect(d.places.length).toBeGreaterThan(0);
  });

  it('GET /api/place/:id devolve detalhes', async () => {
    const { places } = await (await post('/api/search', { query: 'pizzaria em Teresina' })).json();
    const d = await (await fetch(`${base}/api/place/${places[0].id}`)).json();
    expect(d.place.hours.length).toBeGreaterThan(0);
  });

  it('varredura: estimativa e execução com confirmação', async () => {
    const e = await (await post('/api/sweep/estimate', { query: 'barbearia em Parnaíba' })).json();
    expect(e.estimate.cells).toBeGreaterThan(0);
    const semConfirmar = await post('/api/sweep', { query: 'barbearia em Parnaíba' });
    expect(semConfirmar.status).toBe(400);
    const d = await (await post('/api/sweep', { query: 'barbearia em Parnaíba', confirm: true })).json();
    expect(d.places.length).toBeGreaterThan(0);
  });

  it('JSON inválido e rota inexistente dão erro claro', async () => {
    const r = await fetch(`${base}/api/search`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{x' });
    expect((await r.json()).code).toBe('JSON_INVALIDO');
    expect((await fetch(`${base}/api/nada`)).status).toBe(404);
  });
});

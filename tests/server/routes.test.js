// Rotas HTTP de ponta a ponta, com o provedor DEMO e banco em memória (sem Google, custo zero).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createApp } from '../../server/app.js';
import { createContainer } from '../../server/container.js';
import { loadConfig } from '../../server/config.js';

const silent = { info() {}, warn() {}, error() {}, debug() {} };

async function start(env = {}) {
  const config = { ...loadConfig({ DAILY_REQUEST_LIMIT: '50', MONTHLY_REQUEST_LIMIT: '500', ...env }), root: '/nao-existe' };
  const c = createContainer(config, { dbFile: ':memory:', log: silent });
  const app = createApp(c);
  const server = await new Promise((r) => {
    const s = app.listen(0, () => r(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (method, url, body, headers = {}) =>
    fetch(base + url, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json', ...headers } : headers,
      body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
    });
  return { server, base, call, c };
}

describe('rotas (sem senha)', () => {
  let s;
  beforeAll(async () => (s = await start()));
  afterAll(() => s.server.close());

  it('GET /api/status traz modo e uso', async () => {
    const d = await (await s.call('GET', '/api/status')).json();
    expect(d.mode).toBe('demo');
    expect(d.usage.limits).toEqual({ daily: 50, monthly: 500 });
  });

  it('GET /api/health/google explica que está sem chave', async () => {
    expect(await (await s.call('GET', '/api/health/google')).json()).toMatchObject({ ok: false, code: 'SEM_CHAVE' });
  });

  it('POST /api/search valida a entrada com mensagem em português', async () => {
    const r = await s.call('POST', '/api/search', { query: 'ab' });
    expect(r.status).toBe(400);
    const d = await r.json();
    expect(d.code).toBe('DADOS_INVALIDOS');
    expect(d.error).toMatch(/digite o que procurar/);
  });

  it('POST /api/search devolve negócios e grava no histórico', async () => {
    const d = await (await s.call('POST', '/api/search', { query: 'barbearia em Parnaíba' })).json();
    expect(d.places.length).toBeGreaterThan(0);
    const h = await (await s.call('GET', '/api/searches')).json();
    expect(h.searches[0]).toMatchObject({ query: 'barbearia em Parnaíba', kind: 'normal' });
  });

  it('GET /api/place/:id devolve detalhes e valida o id', async () => {
    const { places } = await (await s.call('POST', '/api/search', { query: 'pizzaria em Teresina' })).json();
    const d = await (await s.call('GET', `/api/place/${places[0].id}`)).json();
    expect(d.place.hours.length).toBeGreaterThan(0);
    expect((await s.call('GET', '/api/place/a%20b')).status).toBe(400);
  });

  it('varredura: estimativa, recusa sem confirmação e execução', async () => {
    const e = await (await s.call('POST', '/api/sweep/estimate', { query: 'barbearia em Parnaíba' })).json();
    expect(e.estimate.cells).toBeGreaterThan(0);
    expect((await s.call('POST', '/api/sweep', { query: 'barbearia em Parnaíba' })).status).toBe(400);
    const d = await (await s.call('POST', '/api/sweep', { query: 'barbearia em Parnaíba', confirm: true })).json();
    expect(d.places.length).toBeGreaterThan(0);
  });

  it('CRM: PATCH cria, GET lista com nomes, histórico, CSV e DELETE', async () => {
    const id = 'demo-pet-fortaleza-0'; // nunca buscado neste teste: o demo recria pelo id
    const p1 = await (await s.call('PATCH', `/api/leads/${id}`, { status: 'abordado', notes: 'mandei msg', followUpAt: '2026-11-20' })).json();
    expect(p1.lead).toMatchObject({ placeId: id, status: 'abordado', followUpAt: '2026-11-20' });

    const bad = await s.call('PATCH', `/api/leads/${id}`, { status: 'xyz', nome: 'não pode' });
    expect(bad.status).toBe(400);

    const list = await (await s.call('GET', '/api/leads')).json();
    expect(list.leads).toHaveLength(1);
    expect(list.leads[0]).not.toHaveProperty('place');

    const withPlace = await (await s.call('GET', '/api/leads?include=place')).json();
    expect(withPlace.leads[0].place.name).toBe('Pet Feliz');

    const csv = await s.call('GET', '/api/leads/export.csv');
    expect(csv.headers.get('content-type')).toMatch(/text\/csv/);
    expect(await csv.text()).toContain(id);

    expect((await s.call('DELETE', `/api/leads/${id}`)).status).toBe(200);
    expect((await s.call('GET', `/api/leads/${id}`)).status).toBe(404);
  });

  it('importa o localStorage uma vez, só com dados seus, e os ajustes', async () => {
    const body = {
      leads: [{ placeId: 'p-import', status: 'proposta', notes: 'ok', name: 'ignorado', phone: '86999' }],
      settings: { myName: 'Nathan', price: '250', campoEstranho: 1 },
    };
    const r1 = await (await s.call('POST', '/api/leads/import', body)).json();
    expect(r1).toEqual({ imported: 1, skipped: 0, settingsImported: true });
    const r2 = await (await s.call('POST', '/api/leads/import', body)).json();
    expect(r2).toEqual({ imported: 0, skipped: 1, settingsImported: false });
    const st = await (await s.call('GET', '/api/settings')).json();
    expect(st.settings).toMatchObject({ myName: 'Nathan', price: '250' });
    expect(st.settings).not.toHaveProperty('campoEstranho');
  });

  it('PUT /api/settings valida e salva', async () => {
    expect((await s.call('PUT', '/api/settings', { price: 'caro' })).status).toBe(400);
    const d = await (await s.call('PUT', '/api/settings', { myBusiness: 'NM Sites', onlyMobile: true })).json();
    expect(d.settings).toMatchObject({ myBusiness: 'NM Sites', onlyMobile: true });
  });

  it('JSON inválido e rota inexistente dão erro claro', async () => {
    expect((await (await s.call('POST', '/api/search', '{x')).json()).code).toBe('JSON_INVALIDO');
    expect((await s.call('GET', '/api/nada')).status).toBe(404);
  });

  it('sem APP_PASSWORD a API fica aberta', async () => {
    expect(await (await s.call('GET', '/api/auth/status')).json()).toEqual({ required: false, authenticated: true });
  });
});

describe('rotas com APP_PASSWORD', () => {
  let s;
  beforeAll(async () => (s = await start({ APP_PASSWORD: 'senha-forte-123' })));
  afterAll(() => s.server.close());

  it('bloqueia a API sem login', async () => {
    const r = await s.call('GET', '/api/leads');
    expect(r.status).toBe(401);
    expect((await r.json()).code).toBe('NAO_AUTENTICADO');
    expect(await (await s.call('GET', '/api/auth/status')).json()).toEqual({ required: true, authenticated: false });
  });

  it('senha errada é recusada; a certa cria cookie httpOnly que libera a API', async () => {
    expect((await s.call('POST', '/api/auth/login', { password: 'errada' })).status).toBe(401);
    const ok = await s.call('POST', '/api/auth/login', { password: 'senha-forte-123' });
    expect(ok.status).toBe(200);
    const cookie = ok.headers.get('set-cookie');
    expect(cookie).toMatch(/radar_sessao=.+; Path=\/; HttpOnly; SameSite=Lax/);
    const token = cookie.split(';')[0];
    expect((await s.call('GET', '/api/leads', undefined, { Cookie: token })).status).toBe(200);
    expect((await s.call('GET', '/api/leads', undefined, { Cookie: 'radar_sessao=123.falsificado' })).status).toBe(401);
  });

  it('bloqueia depois de 5 senhas erradas', async () => {
    for (let i = 0; i < 5; i++) await s.call('POST', '/api/auth/login', { password: `errada${i}` });
    const r = await s.call('POST', '/api/auth/login', { password: 'senha-forte-123' });
    expect(r.status).toBe(429);
  });
});

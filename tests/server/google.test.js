// Testes do serviço do Google com fetch MOCKADO — nenhuma chamada real (custo zero).
import { describe, it, expect, vi } from 'vitest';
import { createGooglePlaces } from '../../server/services/google/places.js';
import { explainGoogleError } from '../../server/services/google/errors.js';
import { SEARCH_FIELDS, DETAIL_FIELDS } from '../../server/services/google/fields.js';
import { createCache } from '../../server/services/cache.js';
import { createUsage, createMemoryUsageStore } from '../../server/services/usage.js';
import { loadConfig } from '../../server/config.js';

const config = loadConfig({});

const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const place = (id, extra = {}) => ({ id, displayName: { text: `Lugar ${id}` }, businessStatus: 'OPERATIONAL', ...extra });

function setup(responses, { limits = { daily: 100, monthly: 1000 } } = {}) {
  const fetchImpl = vi.fn();
  responses.forEach((r) => (r instanceof Error ? fetchImpl.mockRejectedValueOnce(r) : fetchImpl.mockResolvedValueOnce(r)));
  const usage = createUsage({ store: createMemoryUsageStore(), limits, pricing: config.pricing });
  const g = createGooglePlaces({ apiKey: 'TESTE', usage, cache: createCache(), fetchImpl, sleep: async () => {} });
  return { g, fetchImpl, usage };
}

describe('field masks', () => {
  it('a lista não pede campos Atmosphere (avaliações) nem horários', () => {
    expect(SEARCH_FIELDS).not.toMatch(/reviews|editorialSummary|OpeningHours/);
    expect(SEARCH_FIELDS).toMatch(/websiteUri/);
  });
  it('os detalhes pedem avaliações e horários', () => {
    expect(DETAIL_FIELDS).toMatch(/reviews/);
    expect(DETAIL_FIELDS).toMatch(/regularOpeningHours/);
  });
});

describe('searchText', () => {
  it('pagina com nextPageToken, deduplica e descarta fechados permanentemente', async () => {
    const { g, fetchImpl, usage } = setup([
      json(200, { places: [place('a'), place('b')], nextPageToken: 'T2' }),
      json(200, { places: [place('b'), place('c', { businessStatus: 'CLOSED_PERMANENTLY' }), place('d')] }),
    ]);
    const r = await g.searchText('barbearia em Parnaíba', { pages: 3 });
    expect(r.places.map((p) => p.id)).toEqual(['a', 'b', 'd']);
    expect(r.requests).toBe(2);
    expect(fetchImpl).toHaveBeenCalledTimes(2); // parou quando não veio nextPageToken
    const body2 = JSON.parse(fetchImpl.mock.calls[1][1].body);
    expect(body2).toMatchObject({ pageToken: 'T2', languageCode: 'pt-BR', regionCode: 'BR', pageSize: 20 });
    expect(fetchImpl.mock.calls[0][1].headers['X-Goog-FieldMask']).toBe(SEARCH_FIELDS);
    expect(usage.summary().today.byType.busca).toBe(2);
  });

  it('usa o cache na mesma busca (não paga duas vezes)', async () => {
    const { g, fetchImpl } = setup([json(200, { places: [place('a')] })]);
    await g.searchText('pizzaria', { pages: 1 });
    const again = await g.searchText('pizzaria', { pages: 1 });
    expect(again.fromCache).toBe(true);
    expect(again.requests).toBe(0);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('faz retry exponencial em 429/5xx e conta só a resposta de sucesso', async () => {
    const { g, fetchImpl, usage } = setup([json(503, {}), json(429, { error: { status: 'RESOURCE_EXHAUSTED' } }), json(200, { places: [place('a')] })]);
    const r = await g.searchText('pet shop', { pages: 1 });
    expect(r.places).toHaveLength(1);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(usage.summary().today.byType.busca).toBe(1);
  });

  it('desiste depois de 3 tentativas', async () => {
    const { g, fetchImpl } = setup([json(500, {}), json(500, {}), json(500, {}), json(200, {})]);
    await expect(g.searchText('x', { pages: 1 })).rejects.toMatchObject({ code: 'GOOGLE_INDISPONIVEL' });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('não faz retry em erro de chave', async () => {
    const { g, fetchImpl } = setup([json(400, { error: { status: 'INVALID_ARGUMENT', message: 'API key not valid.', details: [{ reason: 'API_KEY_INVALID' }] } })]);
    await expect(g.searchText('x', { pages: 1 })).rejects.toMatchObject({ code: 'CHAVE_INVALIDA', status: 401 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('recusa quando o limite diário já foi atingido (sem chamar o Google)', async () => {
    const { g, fetchImpl } = setup([], { limits: { daily: 0.5, monthly: 1000 } });
    await expect(g.searchText('x', { pages: 1 })).rejects.toMatchObject({ code: 'LIMITE_DIARIO', status: 429 });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('se o limite estoura no meio da paginação, devolve o que já veio com aviso', async () => {
    const { g } = setup([json(200, { places: [place('a')], nextPageToken: 'T2' })], { limits: { daily: 1, monthly: 1000 } });
    const r = await g.searchText('x', { pages: 3 });
    expect(r.places).toHaveLength(1);
    expect(r.warning).toMatch(/Limite diário/);
  });
});

describe('details / geocode / health', () => {
  it('details normaliza avaliações e horários', async () => {
    const { g, usage } = setup([
      json(200, {
        ...place('a'),
        regularOpeningHours: { weekdayDescriptions: ['segunda-feira: 08:00–18:00'] },
        reviews: [{ rating: 5, text: { text: 'Ótimo!' }, authorAttribution: { displayName: 'Ana' } }],
      }),
    ]);
    const r = await g.details('a');
    expect(r.place.hours).toHaveLength(1);
    expect(r.place.reviews[0]).toMatchObject({ author: 'Ana', rating: 5, text: 'Ótimo!' });
    expect(usage.summary().today.byType.detalhes).toBe(1);
  });

  it('geocode usa IDs Only (grátis) + Details Essentials', async () => {
    const { g, fetchImpl, usage } = setup([
      json(200, { places: [{ id: 'cidade' }] }),
      json(200, { id: 'cidade', formattedAddress: 'Parnaíba - PI', location: { latitude: -2.9, longitude: -41.7 }, viewport: { low: { latitude: -3, longitude: -41.8 }, high: { latitude: -2.8, longitude: -41.6 } } }),
    ]);
    const r = await g.geocode('Parnaíba PI');
    expect(r.viewport.low.latitude).toBe(-3);
    expect(fetchImpl.mock.calls[0][1].headers['X-Goog-FieldMask']).toBe('places.id');
    const s = usage.summary();
    expect(s.today.byType).toEqual({ ids_gratis: 1, geocodificacao: 1 });
    expect(s.today.total).toBe(1); // o passo grátis não conta no limite
  });

  it('health funciona mesmo com o limite estourado (chamada grátis)', async () => {
    const { g } = setup([json(200, { places: [{ id: 'x' }] })], { limits: { daily: 0.5, monthly: 1 } });
    await expect(g.health()).resolves.toMatchObject({ ok: true });
  });
});

describe('explainGoogleError', () => {
  it.each([
    [400, { error: { message: 'API key not valid. Please pass a valid API key.', details: [{ reason: 'API_KEY_INVALID' }] } }, 'CHAVE_INVALIDA'],
    [403, { error: { status: 'PERMISSION_DENIED', message: 'Places API (New) has not been used in project 123 before or it is disabled.', details: [{ reason: 'SERVICE_DISABLED', metadata: { activationUrl: 'https://console.x/ativar' } }] } }, 'API_DESATIVADA'],
    [403, { error: { status: 'PERMISSION_DENIED', message: 'This API method requires billing to be enabled.', details: [{ reason: 'BILLING_DISABLED' }] } }, 'FATURAMENTO_DESATIVADO'],
    [403, { error: { message: 'Requests from referer <empty> are blocked.', details: [{ reason: 'API_KEY_HTTP_REFERRER_BLOCKED' }] } }, 'CHAVE_RESTRITA_DOMINIO'],
    [403, { error: { message: 'The provided API key has an IP address restriction.', details: [{ reason: 'API_KEY_IP_ADDRESS_BLOCKED' }] } }, 'CHAVE_RESTRITA_IP'],
    [403, { error: { message: 'Requests to this API places.googleapis.com method are blocked.', details: [{ reason: 'API_KEY_SERVICE_BLOCKED' }] } }, 'CHAVE_SEM_PERMISSAO'],
    [429, { error: { status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded', details: [{ reason: 'RATE_LIMIT_EXCEEDED' }] } }, 'COTA_ESTOURADA'],
    [503, {}, 'GOOGLE_INDISPONIVEL'],
  ])('HTTP %i → %s', (status, body, code) => {
    const e = explainGoogleError(status, body);
    expect(e.code).toBe(code);
    expect(e.message).toBeTruthy();
  });

  it('usa o link de ativação que o Google manda', () => {
    const e = explainGoogleError(403, { error: { details: [{ reason: 'SERVICE_DISABLED', metadata: { activationUrl: 'https://console.x/ativar' } }] } });
    expect(e.link).toBe('https://console.x/ativar');
  });
});

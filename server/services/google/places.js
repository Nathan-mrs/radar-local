// Serviço da Google Places API (New): busca, detalhes, geocodificação e verificação da chave.
// Cada chamada paga passa por: limite (usage) → retry exponencial → contador → cache curto.
import { AppError } from '../../lib/errors.js';
import { explainGoogleError } from './errors.js';
import {
  SEARCH_FIELDS,
  DETAIL_FIELDS,
  BASIC_DETAIL_FIELDS,
  GEOCODE_SEARCH_FIELDS,
  GEOCODE_DETAIL_FIELDS,
  HEALTH_FIELDS,
} from './fields.js';

const BASE = 'https://places.googleapis.com/v1';
const LANG = { languageCode: 'pt-BR', regionCode: 'BR' };
const RETRIABLE = new Set([429, 500, 502, 503, 504]);

export function normalizePlace(p = {}) {
  return {
    id: p.id,
    name: p.displayName?.text || 'Sem nome',
    address: p.formattedAddress || '',
    shortAddress: p.shortFormattedAddress || p.formattedAddress || '',
    lat: p.location?.latitude ?? null,
    lng: p.location?.longitude ?? null,
    rating: p.rating ?? null,
    reviewsCount: p.userRatingCount ?? 0,
    website: p.websiteUri || null,
    phone: p.nationalPhoneNumber || null,
    phoneIntl: p.internationalPhoneNumber || null,
    category: p.primaryTypeDisplayName?.text || '',
    mapsUrl: p.googleMapsUri || null,
    status: p.businessStatus || 'OPERATIONAL',
    hours: p.regularOpeningHours?.weekdayDescriptions || [],
    summary: p.editorialSummary?.text || '',
    reviews: (p.reviews || []).map((r) => ({
      author: r.authorAttribution?.displayName || 'Cliente',
      rating: r.rating,
      text: r.text?.text || r.originalText?.text || '',
      when: r.relativePublishTimeDescription || '',
    })),
  };
}

/** Junta listas, remove duplicados por place_id e descarta negócios fechados permanentemente. */
export function dedupePlaces(list) {
  const map = new Map();
  for (const p of list) if (p?.id && !map.has(p.id)) map.set(p.id, p);
  return [...map.values()].filter((p) => p.status !== 'CLOSED_PERMANENTLY');
}

export function createGooglePlaces({
  apiKey,
  usage,
  cache,
  fetchImpl = globalThis.fetch,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  maxAttempts = 3,
  baseDelayMs = 600,
  log = () => {},
}) {
  /** Uma requisição à API com limite, retry exponencial (máx. 3 tentativas) e contagem. */
  async function request(type, url, { method = 'GET', body, fieldMask, skipLimit = false }) {
    if (!skipLimit) usage.assertCanSpend(1, type);
    let lastErr;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      let res;
      try {
        res = await fetchImpl(url, {
          method,
          headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': apiKey, 'X-Goog-FieldMask': fieldMask },
          body: body ? JSON.stringify(body) : undefined,
        });
      } catch (e) {
        // Falha de rede: tenta de novo.
        lastErr = new AppError('Não foi possível falar com o Google (sem internet ou bloqueio de rede).', {
          status: 502,
          code: 'SEM_CONEXAO',
          hint: 'Confira sua conexão e tente de novo.',
          details: { cause: String(e?.message || e) },
        });
        if (attempt < maxAttempts) {
          await sleep(backoff(attempt));
          continue;
        }
        throw lastErr;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        usage.record(type, 1); // o Google só cobra respostas com sucesso
        return data;
      }
      lastErr = explainGoogleError(res.status, data);
      if (RETRIABLE.has(res.status) && attempt < maxAttempts) {
        log(`[google] ${res.status} em ${type}, tentativa ${attempt}/${maxAttempts}; tentando de novo…`);
        await sleep(backoff(attempt));
        continue;
      }
      throw lastErr;
    }
    throw lastErr;
  }

  const backoff = (attempt) => baseDelayMs * 2 ** (attempt - 1) + Math.floor(Math.random() * 250);

  return {
    mode: 'live',

    /**
     * Text Search paginada (até 3 páginas de 20 = 60 resultados).
     * Se o limite de uso estourar no meio, devolve o que já veio com um aviso.
     */
    async searchText(textQuery, { pages = 1, locationRestriction, locationBias } = {}) {
      const key = `search:${JSON.stringify({ textQuery, pages, locationRestriction, locationBias })}`;
      const hit = cache.get(key);
      if (hit) return { ...hit, requests: 0, fromCache: true };

      const all = [];
      let pageToken;
      let requests = 0;
      let warning;
      for (let i = 0; i < Math.min(3, Math.max(1, pages)); i++) {
        try {
          const data = await request('busca', `${BASE}/places:searchText`, {
            method: 'POST',
            fieldMask: SEARCH_FIELDS,
            body: {
              textQuery,
              ...LANG,
              pageSize: 20,
              ...(locationRestriction ? { locationRestriction } : {}),
              ...(locationBias ? { locationBias } : {}),
              ...(pageToken ? { pageToken } : {}),
            },
          });
          requests++;
          all.push(...(data.places || []).map(normalizePlace));
          pageToken = data.nextPageToken;
          if (!pageToken) break;
        } catch (e) {
          if (i > 0 && (e.code === 'LIMITE_DIARIO' || e.code === 'LIMITE_MENSAL')) {
            warning = `${e.message} Mostrando só as ${i} primeira(s) página(s).`;
            break;
          }
          throw e;
        }
      }
      const result = { places: dedupePlaces(all), hasMore: Boolean(pageToken) };
      if (!warning) cache.set(key, result);
      return { ...result, requests, fromCache: false, warning };
    },

    /** Detalhes completos (avaliações e horários) — só quando você abre o lead. */
    async details(id) {
      const key = `details:${id}`;
      const hit = cache.get(key);
      if (hit) return { place: hit, requests: 0, fromCache: true };
      const data = await request('detalhes', `${BASE}/places/${encodeURIComponent(id)}?languageCode=pt-BR&regionCode=BR`, {
        fieldMask: DETAIL_FIELDS,
      });
      return { place: cache.set(key, normalizePlace(data)), requests: 1, fromCache: false };
    },

    /** Resumo barato (nome e endereço, SKU Pro) — usado pelo funil na Fase 2. */
    async basicDetails(id) {
      const key = `basic:${id}`;
      const hit = cache.get(key) || cache.get(`details:${id}`);
      if (hit) return { place: hit, requests: 0, fromCache: true };
      const data = await request('detalhes_basicos', `${BASE}/places/${encodeURIComponent(id)}?languageCode=pt-BR&regionCode=BR`, {
        fieldMask: BASIC_DETAIL_FIELDS,
      });
      return { place: cache.set(key, normalizePlace(data)), requests: 1, fromCache: false };
    },

    /**
     * Geocodifica uma cidade em 2 passos baratos:
     *  1) Text Search IDs Only (grátis) → place_id da cidade
     *  2) Place Details Essentials (US$ 5/mil) → centro e viewport
     */
    async geocode(cityText) {
      const key = `geo:${cityText.toLowerCase()}`;
      const hit = cache.get(key);
      if (hit) return { ...hit, requests: 0, fromCache: true };
      const found = await request('ids_gratis', `${BASE}/places:searchText`, {
        method: 'POST',
        fieldMask: GEOCODE_SEARCH_FIELDS,
        body: { textQuery: cityText, ...LANG, pageSize: 1 },
        skipLimit: true,
      });
      const id = found.places?.[0]?.id;
      if (!id) {
        throw new AppError(`Não encontrei a cidade "${cityText}".`, {
          status: 404,
          code: 'CIDADE_NAO_ENCONTRADA',
          hint: 'Escreva a cidade com a UF, ex.: "Parnaíba PI".',
        });
      }
      const d = await request('geocodificacao', `${BASE}/places/${encodeURIComponent(id)}?languageCode=pt-BR&regionCode=BR`, {
        fieldMask: GEOCODE_DETAIL_FIELDS,
      });
      if (!d.viewport?.low || !d.viewport?.high) {
        throw new AppError(`O Google não devolveu os limites de "${cityText}".`, { status: 422, code: 'SEM_VIEWPORT' });
      }
      const result = {
        name: d.formattedAddress || cityText,
        center: { lat: d.location?.latitude, lng: d.location?.longitude },
        viewport: {
          low: { latitude: d.viewport.low.latitude, longitude: d.viewport.low.longitude },
          high: { latitude: d.viewport.high.latitude, longitude: d.viewport.high.longitude },
        },
      };
      cache.set(key, result);
      return { ...result, requests: 1, fromCache: false };
    },

    /** Verifica a chave com a chamada mais barata que existe (Text Search IDs Only = grátis). */
    async health() {
      await request('ids_gratis', `${BASE}/places:searchText`, {
        method: 'POST',
        fieldMask: HEALTH_FIELDS,
        body: { textQuery: 'Parnaíba PI', ...LANG, pageSize: 1 },
        skipLimit: true,
      });
      return { ok: true, mode: 'live', message: 'Chave válida: a Places API (New) respondeu normalmente.' };
    },
  };
}

// Provedor do MODO DEMO: mesma interface do serviço do Google, mas com dados fictícios e custo zero.
import { AppError } from '../lib/errors.js';
import { demoSearch, demoDetails, DEMO_CITIES } from '../demo.js';

const norm = (s) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

export function createDemoProvider() {
  return {
    mode: 'demo',
    async searchText(textQuery, { cityHint } = {}) {
      const q = cityHint ? `${textQuery} em ${cityHint}` : textQuery;
      return { places: demoSearch(q), requests: 0, fromCache: false, hasMore: false };
    },
    async details(id) {
      const place = demoDetails(id);
      if (!place) throw new AppError('Negócio de demonstração não encontrado. Refaça a busca.', { status: 404, code: 'NAO_ENCONTRADO' });
      return { place, requests: 0, fromCache: false };
    },
    async basicDetails(id) {
      return this.details(id);
    },
    async geocode(cityText) {
      const c = DEMO_CITIES.find((x) => norm(cityText).includes(x.key));
      if (!c) {
        throw new AppError(`No modo demo só existem estas cidades: ${DEMO_CITIES.map((x) => x.name).join(', ')}.`, {
          status: 404,
          code: 'CIDADE_NAO_ENCONTRADA',
        });
      }
      return {
        name: `${c.name} - ${c.uf}`,
        center: { lat: c.lat, lng: c.lng },
        viewport: { low: { latitude: c.lat - 0.04, longitude: c.lng - 0.05 }, high: { latitude: c.lat + 0.04, longitude: c.lng + 0.05 } },
        requests: 0,
        fromCache: false,
      };
    },
    async health() {
      return {
        ok: false,
        mode: 'demo',
        code: 'SEM_CHAVE',
        message: 'Nenhuma chave configurada: o app está em modo demo, com dados fictícios.',
        hint: 'Cole sua chave em GOOGLE_PLACES_API_KEY no arquivo .env e reinicie o servidor.',
      };
    },
  };
}

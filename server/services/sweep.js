// Modo "varredura": cobre a cidade com uma grade de retângulos e busca em cada célula.
// Motivo: a Text Search devolve no máximo 60 resultados por consulta; numa cidade grande isso é pouco.
// Importante (doc oficial): `locationRestriction` só aceita RETÂNGULO e só vale para buscas por
// categoria — por isso cada célula busca só o termo ("barbearia"), sem o nome da cidade.
import { AppError } from '../lib/errors.js';
import { dedupePlaces } from './google/places.js';

const KM_PER_DEG_LAT = 110.574;
const kmPerDegLng = (lat) => 111.32 * Math.cos((lat * Math.PI) / 180);

/** "barbearia em Parnaíba PI" → { term: 'barbearia', city: 'Parnaíba PI' } */
export function parseSweepQuery(query = '') {
  const m = String(query)
    .trim()
    .match(/^(.+?)\s+(?:em|no|na|perto de)\s+(.+)$/i);
  if (!m) {
    throw new AppError('Para a varredura, escreva o que procura e a cidade, ex.: "barbearia em Parnaíba PI".', {
      status: 400,
      code: 'VARREDURA_FORMATO',
    });
  }
  return { term: m[1].trim(), city: m[2].trim() };
}

/**
 * Divide o viewport da cidade em células de ~cellKm × cellKm.
 * Se passar de maxCells, aumenta o tamanho da célula até caber (e avisa).
 */
export function buildGrid(viewport, { cellKm = 2.5, maxCells = 36 } = {}) {
  const { low, high } = viewport;
  const midLat = (low.latitude + high.latitude) / 2;
  const heightKm = Math.abs(high.latitude - low.latitude) * KM_PER_DEG_LAT;
  const widthKm = Math.abs(high.longitude - low.longitude) * kmPerDegLng(midLat);

  let size = cellKm;
  let rows = Math.max(1, Math.ceil(heightKm / size));
  let cols = Math.max(1, Math.ceil(widthKm / size));
  while (rows * cols > maxCells) {
    size *= 1.15;
    rows = Math.max(1, Math.ceil(heightKm / size));
    cols = Math.max(1, Math.ceil(widthKm / size));
  }

  const dLat = (high.latitude - low.latitude) / rows;
  const dLng = (high.longitude - low.longitude) / cols;
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      cells.push({
        rectangle: {
          low: { latitude: low.latitude + r * dLat, longitude: low.longitude + c * dLng },
          high: { latitude: low.latitude + (r + 1) * dLat, longitude: low.longitude + (c + 1) * dLng },
        },
      });
    }
  }
  return {
    cells,
    rows,
    cols,
    cellKm: Math.round(size * 10) / 10,
    enlarged: size > cellKm + 1e-9,
    areaKm2: Math.round(heightKm * widthKm),
  };
}

export function createSweep({ provider, usage, pricing, defaults }) {
  async function plan(query, { cellKm = defaults.cellKm, pagesPerCell = 1 } = {}) {
    const { term, city } = parseSweepQuery(query);
    const geo = await provider.geocode(city);
    const grid = buildGrid(geo.viewport, { cellKm, maxCells: defaults.maxCells });
    const pages = Math.min(3, Math.max(1, Number(pagesPerCell) || 1));
    const minRequests = grid.cells.length;
    const maxRequests = grid.cells.length * pages;
    const price = pricing.busca?.usdPer1000 ?? 0;
    return {
      term,
      city,
      cityName: geo.name,
      center: geo.center,
      viewport: geo.viewport,
      grid,
      pagesPerCell: pages,
      estimate: {
        cells: grid.cells.length,
        minRequests,
        maxRequests,
        geocodeRequests: geo.requests,
        minCostUsd: Math.round(minRequests * price * 10) / 10000,
        maxCostUsd: Math.round(maxRequests * price * 10) / 10000,
        remaining: usage.remaining(),
      },
    };
  }

  return {
    /** Só calcula: geocodifica (1 req. barata, com cache) e devolve a estimativa. */
    async estimate(query, opts) {
      const p = await plan(query, opts);
      const { grid, ...rest } = p;
      return { ...rest, grid: { rows: grid.rows, cols: grid.cols, cellKm: grid.cellKm, enlarged: grid.enlarged, areaKm2: grid.areaKm2 } };
    },

    /** Executa a varredura. Exige a confirmação do usuário e checa o limite ANTES de começar. */
    async run(query, { confirm, cellKm, pagesPerCell, concurrency = 4 } = {}) {
      if (confirm !== true) {
        throw new AppError('Confirme a estimativa de requisições antes de rodar a varredura.', { status: 400, code: 'VARREDURA_SEM_CONFIRMACAO' });
      }
      const p = await plan(query, { cellKm, pagesPerCell });
      const { remaining } = p.estimate;
      const left = Math.min(remaining.daily ?? Infinity, remaining.monthly ?? Infinity);
      if (left < p.estimate.minRequests) {
        throw new AppError(
          `A varredura precisa de pelo menos ${p.estimate.minRequests} requisições, mas só restam ${left} dentro dos seus limites.`,
          { status: 429, code: 'VARREDURA_ACIMA_DO_LIMITE', hint: 'Aumente o tamanho da célula (menos células) ou os limites no .env.' }
        );
      }

      const all = [];
      let requests = 0;
      let cellsDone = 0;
      let warning;
      let next = 0;
      const worker = async () => {
        while (next < p.grid.cells.length && !warning) {
          const cell = p.grid.cells[next++];
          try {
            const r = await provider.searchText(p.term, {
              pages: p.pagesPerCell,
              locationRestriction: { rectangle: cell.rectangle },
              cityHint: p.city,
            });
            all.push(...r.places);
            requests += r.requests;
            cellsDone++;
            if (r.warning) warning = r.warning;
          } catch (e) {
            if (e.code === 'LIMITE_DIARIO' || e.code === 'LIMITE_MENSAL') {
              warning = `${e.message} A varredura parou em ${cellsDone} de ${p.grid.cells.length} células.`;
              return;
            }
            throw e;
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(concurrency, p.grid.cells.length) }, worker));

      return {
        term: p.term,
        city: p.city,
        cityName: p.cityName,
        places: dedupePlaces(all),
        requests: requests + p.estimate.geocodeRequests,
        cells: p.grid.cells.length,
        cellsDone,
        warning,
      };
    },
  };
}

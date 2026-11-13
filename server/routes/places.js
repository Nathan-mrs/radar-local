// Busca no Google (normal e varredura) e detalhes de um negócio.
import { Router } from 'express';
import { z } from 'zod';
import { validate, placeIdSchema } from '../middlewares/validate.js';
import { wrap } from '../middlewares/errors.js';
import { createSweep } from '../services/sweep.js';

const searchBody = z.object({
  query: z.string().trim().min(3, 'digite o que procurar, ex.: "barbearia em Parnaíba"').max(200),
  pages: z.coerce.number().int().min(1).max(3).optional(),
});
const sweepBody = z.object({
  query: z.string().trim().min(3).max(200),
  cellKm: z.coerce.number().min(1).max(10).optional(),
  pagesPerCell: z.coerce.number().int().min(1).max(3).default(1),
  confirm: z.boolean().optional(),
});

export function placesRoutes({ config, provider, usage, searches }) {
  const r = Router();
  const sweep = createSweep({ provider, usage, pricing: config.pricing, defaults: config.sweep });

  r.post(
    '/search',
    validate({ body: searchBody }),
    wrap(async (req, res) => {
      const { query } = req.valid.body;
      const pages = Math.min(config.google.maxPages, req.valid.body.pages ?? config.google.maxPages);
      const out = await provider.searchText(query, { pages });
      searches.record({ query, kind: 'normal', results: out.places.length, requests: out.requests, fromCache: out.fromCache });
      res.json({ mode: provider.mode, query, places: out.places, requests: out.requests, fromCache: out.fromCache, warning: out.warning, usage: usage.summary() });
    })
  );

  r.post(
    '/sweep/estimate',
    validate({ body: sweepBody }),
    wrap(async (req, res) => {
      const { query, cellKm, pagesPerCell } = req.valid.body;
      const est = await sweep.estimate(query, { cellKm, pagesPerCell });
      res.json({ ...est, mode: provider.mode, usage: usage.summary() });
    })
  );

  r.post(
    '/sweep',
    validate({ body: sweepBody }),
    wrap(async (req, res) => {
      const { query, cellKm, pagesPerCell, confirm } = req.valid.body;
      const out = await sweep.run(query, { confirm, cellKm, pagesPerCell });
      searches.record({ query, kind: 'varredura', results: out.places.length, requests: out.requests });
      res.json({ ...out, mode: provider.mode, query, usage: usage.summary() });
    })
  );

  // Detalhes (avaliações e horários): só quando você abre um negócio.
  r.get(
    '/place/:id',
    validate({ params: z.object({ id: placeIdSchema }) }),
    wrap(async (req, res) => {
      const out = await provider.details(req.valid.params.id);
      res.json({ place: out.place, fromCache: out.fromCache, usage: usage.summary() });
    })
  );

  return r;
}

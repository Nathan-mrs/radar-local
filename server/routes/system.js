// Status do app, uso do Google, verificação da chave e histórico de buscas.
import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../lib/errors.js';
import { validate } from '../middlewares/validate.js';
import { wrap } from '../middlewares/errors.js';

export function systemRoutes({ config, provider, usage, searches }) {
  const r = Router();

  r.get('/status', (_req, res) => {
    res.json({
      mode: provider.mode,
      maxPages: config.google.maxPages,
      cacheTtlMinutes: Math.round(config.cacheTtlMs / 60_000),
      sweep: config.sweep,
      usage: usage.summary(),
    });
  });

  r.get('/usage', (_req, res) => res.json(usage.summary()));

  // Verifica a chave com uma chamada GRATUITA (Text Search IDs Only).
  r.get(
    '/health/google',
    wrap(async (_req, res) => {
      try {
        res.json(await provider.health());
      } catch (e) {
        if (!(e instanceof AppError)) throw e;
        res.json({ ok: false, mode: provider.mode, code: e.code, message: e.message, hint: e.hint, link: e.link, details: e.details });
      }
    })
  );

  r.get('/searches', validate({ query: z.object({ limit: z.coerce.number().int().min(1).max(200).default(20) }) }), (req, res) => {
    res.json({ searches: searches.list(req.valid.query.limit) });
  });

  return r;
}

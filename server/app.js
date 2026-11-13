// Monta o app Express a partir das dependências (facilita testar com o Google mockado).
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { AppError } from './lib/errors.js';
import { createSweep } from './services/sweep.js';

export function createApp({ config, provider, usage, log = console }) {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const sweep = createSweep({ provider, usage, pricing: config.pricing, defaults: config.sweep });
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

  app.get('/api/status', (_req, res) => {
    res.json({
      mode: provider.mode,
      maxPages: config.google.maxPages,
      cacheTtlMinutes: Math.round(config.cacheTtlMs / 60_000),
      sweep: config.sweep,
      usage: usage.summary(),
    });
  });

  app.get('/api/usage', (_req, res) => res.json(usage.summary()));

  // Verifica a chave com uma chamada GRATUITA (Text Search IDs Only).
  app.get(
    '/api/health/google',
    wrap(async (_req, res) => {
      try {
        res.json(await provider.health());
      } catch (e) {
        if (!(e instanceof AppError)) throw e;
        res.json({ ok: false, mode: provider.mode, code: e.code, message: e.message, hint: e.hint, link: e.link, details: e.details });
      }
    })
  );

  app.post(
    '/api/search',
    wrap(async (req, res) => {
      const query = String(req.body?.query || '').trim();
      if (query.length < 3) throw new AppError('Digite o que procurar, ex.: "barbearia em Parnaíba".', { status: 400, code: 'BUSCA_CURTA' });
      const pages = Math.min(config.google.maxPages, Math.max(1, Number(req.body?.pages) || config.google.maxPages));
      const r = await provider.searchText(query, { pages });
      res.json({ mode: provider.mode, query, places: r.places, requests: r.requests, fromCache: r.fromCache, warning: r.warning, usage: usage.summary() });
    })
  );

  app.post(
    '/api/sweep/estimate',
    wrap(async (req, res) => {
      const est = await sweep.estimate(String(req.body?.query || ''), {
        cellKm: Number(req.body?.cellKm) || undefined,
        pagesPerCell: Number(req.body?.pagesPerCell) || 1,
      });
      res.json({ ...est, mode: provider.mode, usage: usage.summary() });
    })
  );

  app.post(
    '/api/sweep',
    wrap(async (req, res) => {
      const r = await sweep.run(String(req.body?.query || ''), {
        confirm: req.body?.confirm === true,
        cellKm: Number(req.body?.cellKm) || undefined,
        pagesPerCell: Number(req.body?.pagesPerCell) || 1,
      });
      res.json({ ...r, mode: provider.mode, query: req.body.query, usage: usage.summary() });
    })
  );

  // Detalhes (avaliações e horários): só quando você abre um negócio, para economizar.
  app.get(
    '/api/place/:id',
    wrap(async (req, res) => {
      const r = await provider.details(req.params.id);
      res.json({ place: r.place, fromCache: r.fromCache, usage: usage.summary() });
    })
  );

  app.use('/api', (_req, _res, next) => next(new AppError('Rota da API não encontrada.', { status: 404, code: 'ROTA_INEXISTENTE' })));

  // Em produção (npm run build && npm start) o próprio servidor entrega o front.
  const dist = path.join(config.root, 'dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  // Tratamento de erros centralizado.
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof AppError) return res.status(err.status).json(err.toJSON());
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON inválido no corpo da requisição.', code: 'JSON_INVALIDO' });
    log.error?.('[erro]', err);
    res.status(500).json({ error: 'Erro interno no servidor. Veja o terminal para detalhes.', code: 'ERRO_INTERNO' });
  });

  return app;
}

// Ajustes (seu nome, negócio, preço e filtros padrão) e login.
import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middlewares/validate.js';

const settingsBody = z
  .object({
    myName: z.string().trim().max(80),
    myBusiness: z.string().trim().max(80),
    price: z.union([z.string(), z.number()]).transform(String).refine((v) => v === '' || /^\d+([.,]\d{1,2})?$/.test(v), 'use só números, ex.: 197'),
    setup: z.union([z.string(), z.number()]).transform(String).refine((v) => v === '' || /^\d+([.,]\d{1,2})?$/.test(v), 'use só números'),
    minRating: z.coerce.number().min(0).max(5),
    minReviews: z.coerce.number().int().min(0).max(100000),
    siteFilter: z.enum(['sem-site-ou-social', 'sem-site', 'todos']),
    onlyMobile: z.boolean(),
  })
  .partial()
  .strict();

export function settingsRoutes({ settings }) {
  const r = Router();
  r.get('/', (_req, res) => res.json({ settings: settings.get() }));
  r.put('/', validate({ body: settingsBody }), (req, res) => res.json({ settings: settings.update(req.valid.body) }));
  return r;
}

export function authRoutes({ auth }) {
  const r = Router();
  r.get('/status', (req, res) => res.json({ required: auth.enabled, authenticated: auth.isAuthenticated(req) }));
  r.post('/login', validate({ body: z.object({ password: z.string().min(1).max(200) }) }), (req, res) => {
    res.json(auth.login(req, res, req.valid.body.password));
  });
  r.post('/logout', (req, res) => res.json(auth.logout(req, res)));
  return r;
}

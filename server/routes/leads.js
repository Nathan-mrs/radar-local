// CRM: leads (só place_id + dados seus), exportação CSV e importação do localStorage.
import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../lib/errors.js';
import { validate, placeIdSchema, dateSchema } from '../middlewares/validate.js';
import { wrap } from '../middlewares/errors.js';
import { STATUSES } from '../services/leads.js';

const urlOrEmpty = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === '' || /^https?:\/\/\S+$/i.test(v), 'precisa começar com http:// ou https://')
  .transform((v) => v || null);

const patchBody = z
  .object({
    status: z.enum(STATUSES).optional(),
    notes: z.string().max(5000).optional(),
    previewUrl: urlOrEmpty.nullable().optional(),
    followUpAt: dateSchema.nullable().optional(),
  })
  .strict();

const legacyEntry = z.object({
  placeId: placeIdSchema,
  status: z.string().max(40).optional(),
  notes: z.string().max(5000).optional(),
  previewUrl: z.string().max(500).optional().nullable(),
  updatedAt: z.string().max(40).optional(),
  history: z.array(z.object({ status: z.string().max(40), at: z.string().max(40).optional() })).max(200).optional(),
});

export function leadsRoutes({ leads, settings, usage }) {
  const r = Router();

  // ?include=place → junta nome/endereço do Google (Place Details Pro, cache curto). Nada disso é salvo.
  r.get(
    '/',
    validate({ query: z.object({ include: z.enum(['place']).optional() }) }),
    wrap(async (req, res) => {
      const list = leads.list();
      if (req.valid.query.include !== 'place') return res.json({ leads: list });
      const out = await leads.withPlaces(list);
      res.json({ leads: out.leads, requests: out.requests, warning: out.warning, usage: usage.summary() });
    })
  );

  r.get('/export.csv', (_req, res) => {
    const day = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="funil-radar-local-${day}.csv"`);
    res.send(leads.toCsv());
  });

  // Importação única do funil antigo (localStorage) + ajustes, na primeira abertura.
  r.post(
    '/import',
    validate({ body: z.object({ leads: z.array(legacyEntry).max(5000), settings: z.record(z.unknown()).optional() }) }),
    (req, res) => {
      const result = leads.importLegacy(req.valid.body.leads);
      let settingsImported = false;
      if (req.valid.body.settings && settings.isEmpty()) {
        const allowed = ['myName', 'myBusiness', 'price', 'setup', 'minRating', 'minReviews', 'siteFilter', 'onlyMobile'];
        const s = Object.fromEntries(Object.entries(req.valid.body.settings).filter(([k]) => allowed.includes(k)));
        settings.update(s);
        settingsImported = true;
      }
      res.json({ ...result, settingsImported });
    }
  );

  r.get('/:placeId', validate({ params: z.object({ placeId: placeIdSchema }) }), (req, res) => {
    const lead = leads.get(req.valid.params.placeId);
    if (!lead) throw new AppError('Lead não encontrado.', { status: 404, code: 'LEAD_NAO_ENCONTRADO' });
    res.json({ lead });
  });

  // Cria se não existir (abrir um negócio e marcar status já coloca no funil).
  r.patch('/:placeId', validate({ params: z.object({ placeId: placeIdSchema }), body: patchBody }), (req, res) => {
    res.json({ lead: leads.upsert(req.valid.params.placeId, req.valid.body) });
  });

  r.delete('/:placeId', validate({ params: z.object({ placeId: placeIdSchema }) }), (req, res) => {
    leads.remove(req.valid.params.placeId);
    res.json({ ok: true });
  });

  return r;
}

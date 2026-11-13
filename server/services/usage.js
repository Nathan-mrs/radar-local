// Contador PERSISTENTE de requisições ao Google, por dia, mês e tipo.
// Fase 1: arquivo JSON em data/usage.json. Fase 2: tabela `usage` no SQLite (mesma interface).
import fs from 'node:fs';
import path from 'node:path';
import { AppError } from '../lib/errors.js';

/** Tipos contados. "ids_gratis" (teste da chave e 1º passo da geocodificação) é gratuito e não entra nos limites. */
export const USAGE_TYPES = ['busca', 'detalhes', 'detalhes_basicos', 'geocodificacao', 'ids_gratis'];
const FREE_TYPES = new Set(['ids_gratis']);

export const localDay = (d = new Date()) => {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
};

export function createJsonUsageStore(file) {
  let data = { days: {} };
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!data.days) data = { days: {} };
  } catch {
    /* primeiro uso: arquivo ainda não existe */
  }
  const save = () => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, file);
  };
  return {
    add(day, type, n) {
      const d = (data.days[day] ||= {});
      d[type] = (d[type] || 0) + n;
      save();
    },
    /** { 'AAAA-MM-DD': { tipo: n } } dos dias que começam com o prefixo dado. */
    byPrefix(prefix) {
      return Object.fromEntries(Object.entries(data.days).filter(([k]) => k.startsWith(prefix)));
    },
  };
}

/** Só a memória — usado nos testes. */
export function createMemoryUsageStore() {
  const days = {};
  return {
    add(day, type, n) {
      const d = (days[day] ||= {});
      d[type] = (d[type] || 0) + n;
    },
    byPrefix: (prefix) => Object.fromEntries(Object.entries(days).filter(([k]) => k.startsWith(prefix))),
  };
}

const sumTypes = (days) => {
  const out = {};
  for (const d of Object.values(days)) for (const [t, n] of Object.entries(d)) out[t] = (out[t] || 0) + n;
  return out;
};
const paidTotal = (byType) => Object.entries(byType).reduce((s, [t, n]) => s + (FREE_TYPES.has(t) ? 0 : n), 0);

export function createUsage({ store, limits, pricing, now = () => new Date() }) {
  const today = () => localDay(now());
  const month = () => today().slice(0, 7);

  const current = () => {
    const dayTypes = sumTypes(store.byPrefix(today()));
    const monthTypes = sumTypes(store.byPrefix(month()));
    return { dayTypes, monthTypes, dayPaid: paidTotal(dayTypes), monthPaid: paidTotal(monthTypes) };
  };

  return {
    record(type, n = 1) {
      if (!USAGE_TYPES.includes(type)) throw new Error(`Tipo de uso desconhecido: ${type}`);
      if (n > 0) store.add(today(), type, n);
    },

    /** Lança erro 429 se gastar `n` requisições pagas estouraria o limite diário ou mensal. */
    assertCanSpend(n = 1, type = 'busca') {
      if (FREE_TYPES.has(type)) return;
      const c = current();
      if (limits.daily > 0 && c.dayPaid + n > limits.daily) {
        throw new AppError(`Limite diário de ${limits.daily} requisições ao Google atingido (${c.dayPaid} usadas hoje).`, {
          status: 429,
          code: 'LIMITE_DIARIO',
          hint: 'Aumente DAILY_REQUEST_LIMIT no .env (e reinicie o servidor) ou tente de novo amanhã.',
        });
      }
      if (limits.monthly > 0 && c.monthPaid + n > limits.monthly) {
        throw new AppError(`Limite mensal de ${limits.monthly} requisições ao Google atingido (${c.monthPaid} usadas no mês).`, {
          status: 429,
          code: 'LIMITE_MENSAL',
          hint: 'Aumente MONTHLY_REQUEST_LIMIT no .env (e reinicie o servidor) ou espere o próximo mês.',
        });
      }
    },

    remaining() {
      const c = current();
      return {
        daily: limits.daily > 0 ? Math.max(0, limits.daily - c.dayPaid) : Infinity,
        monthly: limits.monthly > 0 ? Math.max(0, limits.monthly - c.monthPaid) : Infinity,
      };
    },

    summary() {
      const c = current();
      const cost = (byType, applyFree) =>
        Object.entries(byType).reduce((s, [t, n]) => {
          const p = pricing[t];
          if (!p) return s;
          const billable = applyFree ? Math.max(0, n - p.freePerMonth) : n;
          return s + (billable * p.usdPer1000) / 1000;
        }, 0);
      const r = this.remaining();
      const fin = (n) => (Number.isFinite(n) ? n : null);
      return {
        today: { date: today(), byType: c.dayTypes, total: c.dayPaid, costUsd: round2(cost(c.dayTypes, false)) },
        month: {
          month: month(),
          byType: c.monthTypes,
          total: c.monthPaid,
          costUsd: round2(cost(c.monthTypes, false)),
          costAfterFreeUsd: round2(cost(c.monthTypes, true)),
        },
        limits: { daily: limits.daily, monthly: limits.monthly },
        remaining: { daily: fin(r.daily), monthly: fin(r.monthly) },
        pricing: Object.fromEntries(
          Object.entries(pricing).map(([t, p]) => [t, { ...p, freePerMonth: fin(p.freePerMonth) }])
        ),
        pricingUrl: 'https://developers.google.com/maps/billing-and-pricing/pricing',
      };
    },
  };
}

const round2 = (n) => Math.round(n * 100) / 100;

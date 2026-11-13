import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createUsage, createMemoryUsageStore } from '../../server/services/usage.js';
import { openDb } from '../../server/db/index.js';
import { createSqliteUsageStore, importUsageJson } from '../../server/services/store.js';
import { createCache } from '../../server/services/cache.js';
import { buildGrid, parseSweepQuery, createSweep } from '../../server/services/sweep.js';
import { loadConfig } from '../../server/config.js';

const config = loadConfig({});

describe('contador de uso', () => {
  it('separa por tipo, soma no mês e calcula custo estimado', () => {
    let now = new Date(2026, 10, 13, 10);
    const u = createUsage({ store: createMemoryUsageStore(), limits: { daily: 10, monthly: 100 }, pricing: config.pricing, now: () => now });
    u.record('busca', 3);
    u.record('detalhes', 1);
    now = new Date(2026, 10, 14, 10);
    u.record('busca', 2);
    const s = u.summary();
    expect(s.today).toMatchObject({ date: '2026-11-14', total: 2 });
    expect(s.month.byType).toEqual({ busca: 5, detalhes: 1 });
    expect(s.month.costUsd).toBeCloseTo((5 * 35 + 1 * 25) / 1000, 3);
    expect(s.month.costAfterFreeUsd).toBe(0); // dentro da cota grátis
    expect(s.remaining).toEqual({ daily: 8, monthly: 94 });
  });

  it('bloqueia ao atingir o limite diário e o mensal', () => {
    const u = createUsage({ store: createMemoryUsageStore(), limits: { daily: 2, monthly: 3 }, pricing: config.pricing });
    u.record('busca', 2);
    expect(() => u.assertCanSpend(1)).toThrow(/Limite diário de 2/);
    expect(() => u.assertCanSpend(1, 'ids_gratis')).not.toThrow();
  });

  it('persiste no SQLite entre reinícios', () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'radar-')), 'radar.db');
    const mk = (db) => createUsage({ store: createSqliteUsageStore(db), limits: { daily: 10, monthly: 10 }, pricing: config.pricing });
    const db1 = openDb(file);
    mk(db1).record('busca', 4);
    mk(db1).record('busca', 1);
    db1.close();
    const db2 = openDb(file);
    expect(mk(db2).summary().today.byType.busca).toBe(5);
    db2.close();
  });

  it('migra o usage.json da Fase 1 para o banco', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'radar-'));
    const file = path.join(dir, 'usage.json');
    fs.writeFileSync(file, JSON.stringify({ days: { '2026-11-13': { busca: 3, ids_gratis: 1 } } }));
    const db = openDb(':memory:');
    expect(importUsageJson(db, file)).toBe(2);
    expect(createSqliteUsageStore(db).byPrefix('2026-11')).toEqual({ '2026-11-13': { busca: 3, ids_gratis: 1 } });
    expect(fs.existsSync(`${file}.migrado`)).toBe(true);
    expect(importUsageJson(db, file)).toBe(0); // não migra duas vezes
  });
});

describe('cache curto', () => {
  it('expira depois do TTL', () => {
    let t = 0;
    const c = createCache({ ttlMs: 1000, now: () => t });
    c.set('k', 1);
    t = 999;
    expect(c.get('k')).toBe(1);
    t = 1000;
    expect(c.get('k')).toBeUndefined();
  });
});

describe('varredura', () => {
  const viewport = { low: { latitude: -3.0, longitude: -41.85 }, high: { latitude: -2.85, longitude: -41.7 } }; // ~16,6 × 16,6 km

  it('parseSweepQuery separa termo e cidade', () => {
    expect(parseSweepQuery('barbearia em Parnaíba PI')).toEqual({ term: 'barbearia', city: 'Parnaíba PI' });
    expect(parseSweepQuery('clínica odontológica em São Luís')).toEqual({ term: 'clínica odontológica', city: 'São Luís' });
    expect(() => parseSweepQuery('barbearia')).toThrow(/cidade/);
  });

  it('buildGrid cobre o viewport sem buracos', () => {
    const g = buildGrid(viewport, { cellKm: 3, maxCells: 100 });
    expect(g.rows).toBe(6);
    expect(g.cols).toBe(6);
    expect(g.cells).toHaveLength(36);
    expect(g.cells[0].rectangle.low).toEqual(viewport.low);
    expect(g.cells.at(-1).rectangle.high.latitude).toBeCloseTo(viewport.high.latitude);
    expect(g.enlarged).toBe(false);
  });

  it('buildGrid aumenta a célula quando passaria do máximo', () => {
    const g = buildGrid(viewport, { cellKm: 1, maxCells: 20 });
    expect(g.cells.length).toBeLessThanOrEqual(20);
    expect(g.enlarged).toBe(true);
    expect(g.cellKm).toBeGreaterThan(1);
  });

  function sweepWith(limits = { daily: 100, monthly: 1000 }) {
    const usage = createUsage({ store: createMemoryUsageStore(), limits, pricing: config.pricing });
    let n = 0;
    const provider = {
      geocode: vi.fn(async () => ({ name: 'Parnaíba - PI', center: {}, viewport, requests: 1 })),
      searchText: vi.fn(async () => {
        n++;
        usage.record('busca', 1);
        return { places: [{ id: `p${n}` }, { id: 'repetido' }], requests: 1 };
      }),
    };
    return { sweep: createSweep({ provider, usage, pricing: config.pricing, defaults: { cellKm: 3, maxCells: 100 } }), provider };
  }

  it('estimate devolve células e faixa de requisições', async () => {
    const { sweep, provider } = sweepWith();
    const e = await sweep.estimate('barbearia em Parnaíba', { pagesPerCell: 2 });
    expect(e.estimate).toMatchObject({ cells: 36, minRequests: 36, maxRequests: 72 });
    expect(provider.searchText).not.toHaveBeenCalled();
  });

  it('run exige confirmação', async () => {
    const { sweep } = sweepWith();
    await expect(sweep.run('barbearia em Parnaíba', {})).rejects.toMatchObject({ code: 'VARREDURA_SEM_CONFIRMACAO' });
  });

  it('run busca só o termo com locationRestriction em cada célula e deduplica', async () => {
    const { sweep, provider } = sweepWith();
    const r = await sweep.run('barbearia em Parnaíba', { confirm: true });
    expect(provider.searchText).toHaveBeenCalledTimes(36);
    const [term, opts] = provider.searchText.mock.calls[0];
    expect(term).toBe('barbearia');
    expect(opts.locationRestriction.rectangle).toBeDefined();
    expect(r.places).toHaveLength(37); // 36 únicos + 1 repetido
    expect(r.cellsDone).toBe(36);
  });

  it('run recusa antes de começar se não cabe no limite', async () => {
    const { sweep, provider } = sweepWith({ daily: 10, monthly: 1000 });
    await expect(sweep.run('barbearia em Parnaíba', { confirm: true })).rejects.toMatchObject({ code: 'VARREDURA_ACIMA_DO_LIMITE' });
    expect(provider.searchText).not.toHaveBeenCalled();
  });
});

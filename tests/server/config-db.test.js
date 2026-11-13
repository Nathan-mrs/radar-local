import { describe, it, expect, vi } from 'vitest';
import { loadConfig } from '../../server/config.js';
import { openDb, MIGRATIONS } from '../../server/db/index.js';
import { createLeadsService } from '../../server/services/leads.js';
import { createSearchesService, createSettingsService, DEFAULT_SETTINGS } from '../../server/services/store.js';

describe('config (zod)', () => {
  it('usa os padrões quando o .env está vazio', () => {
    const c = loadConfig({});
    expect(c.google.mode).toBe('demo');
    expect(c.port).toBe(3001);
    expect(c.limits).toEqual({ daily: 200, monthly: 2000 });
    expect(c.auth.password).toBe('');
  });

  it('variável vazia conta como não definida', () => {
    expect(loadConfig({ PORT: '', GOOGLE_PLACES_API_KEY: '  ' }).google.mode).toBe('demo');
  });

  it('converte números e liga o modo live com chave', () => {
    const c = loadConfig({ GOOGLE_PLACES_API_KEY: 'AIzaSyA1234567890abcdefghijklmno', DAILY_REQUEST_LIMIT: '50', MAX_PAGES: '3' });
    expect(c.google.mode).toBe('live');
    expect(c.limits.daily).toBe(50);
    expect(c.google.maxPages).toBe(3);
  });

  it('lista TODOS os problemas com mensagem clara', () => {
    expect(() => loadConfig({ PORT: 'abc', MAX_PAGES: '9', APP_PASSWORD: '123', GOOGLE_PLACES_API_KEY: '"minha chave"' })).toThrow(
      /PORT[\s\S]*MAX_PAGES[\s\S]*APP_PASSWORD: precisa ter pelo menos 8[\s\S]*GOOGLE_PLACES_API_KEY: parece inválida|GOOGLE_PLACES_API_KEY[\s\S]*PORT/
    );
    try {
      loadConfig({ PORT: 'abc', MAX_PAGES: '9', APP_PASSWORD: '123' });
    } catch (e) {
      expect(e.message).toMatch(/PORT/);
      expect(e.message).toMatch(/MAX_PAGES/);
      expect(e.message).toMatch(/APP_PASSWORD/);
    }
  });
});

describe('banco', () => {
  it('aplica as migrações e guarda a versão', () => {
    const db = openDb(':memory:');
    expect(db.prepare('PRAGMA user_version').get().user_version).toBe(MIGRATIONS.length);
    const cols = db.prepare('PRAGMA table_info(leads)').all().map((c) => c.name);
    // Termos do Google: nenhuma coluna com conteúdo do Places além do place_id.
    expect(cols).toEqual(['place_id', 'status', 'notes', 'preview_url', 'follow_up_at', 'created_at', 'updated_at']);
  });
});

describe('leads', () => {
  const setup = (provider = {}) => {
    const db = openDb(':memory:');
    let t = 0;
    const now = () => new Date(Date.UTC(2026, 10, 13, 12, 0, t++));
    return createLeadsService({ db, provider, now });
  };

  it('cria no primeiro PATCH e registra o histórico só quando o status muda', () => {
    const s = setup();
    s.upsert('abc', { notes: 'ligar segunda' });
    s.upsert('abc', { status: 'abordado' });
    s.upsert('abc', { notes: 'respondeu no zap' });
    s.upsert('abc', { status: 'abordado' });
    const lead = s.get('abc');
    expect(lead).toMatchObject({ status: 'abordado', notes: 'respondeu no zap' });
    expect(lead.history.map((h) => h.to)).toEqual(['novo', 'abordado']);
    expect(lead.history[1].from).toBe('novo');
  });

  it('previewUrl e followUpAt podem ser apagados com null', () => {
    const s = setup();
    s.upsert('abc', { previewUrl: 'https://x.netlify.app', followUpAt: '2026-11-20' });
    s.upsert('abc', { previewUrl: null, followUpAt: null });
    expect(s.get('abc')).toMatchObject({ previewUrl: null, followUpAt: null });
  });

  it('importa o funil antigo SEM nome/telefone e não sobrescreve existentes', () => {
    const s = setup();
    s.upsert('ja-existe', { status: 'fechado' });
    const r = s.importLegacy([
      { placeId: 'ja-existe', status: 'novo' },
      { placeId: 'p1', status: 'respondeu', notes: 'quer orçamento', name: 'Barbearia X', phone: '86999', history: [{ status: 'abordado', at: '2026-01-01T00:00:00Z' }, { status: 'respondeu', at: '2026-01-02T00:00:00Z' }] },
      { placeId: 'p2', status: 'status-estranho' },
    ]);
    expect(r).toEqual({ imported: 2, skipped: 1 });
    expect(s.get('ja-existe').status).toBe('fechado');
    expect(s.get('p1')).toMatchObject({ status: 'respondeu', notes: 'quer orçamento', createdAt: '2026-01-01T00:00:00Z' });
    expect(s.get('p1').history.map((h) => h.to)).toEqual(['abordado', 'respondeu']);
    expect(s.get('p1')).not.toHaveProperty('name');
    expect(s.get('p2').status).toBe('novo');
  });

  it('withPlaces junta nome/endereço do Google sem salvar e para no limite', async () => {
    const basicDetails = vi
      .fn()
      .mockResolvedValueOnce({ place: { name: 'Barbearia X', category: 'Barbearia', address: 'Rua 1' }, requests: 1 })
      .mockRejectedValueOnce(Object.assign(new Error('Limite diário atingido.'), { code: 'LIMITE_DIARIO' }));
    const s = setup({ basicDetails });
    s.upsert('a', {});
    s.upsert('b', {});
    const out = await s.withPlaces(s.list(), { concurrency: 1 });
    const withName = out.leads.filter((l) => l.place);
    expect(withName).toHaveLength(1);
    expect(withName[0].place.name).toBe('Barbearia X');
    expect(out.warning).toMatch(/Limite diário/);
  });

  it('CSV tem BOM, ; como separador, link do Maps e protege contra fórmula', () => {
    const s = setup();
    s.upsert('p1', { status: 'proposta', notes: '=HYPERLINK("x") "aspas"' });
    const csv = s.toCsv();
    expect(csv.startsWith('﻿place_id;link_google_maps;status')).toBe(true);
    expect(csv).toContain('"https://www.google.com/maps/place/?q=place_id:p1"');
    expect(csv).toContain('"Proposta enviada"');
    expect(csv).toContain(`"'=HYPERLINK(""x"") ""aspas"""`);
  });

  it('remove apaga o lead e o histórico', () => {
    const s = setup();
    s.upsert('p1', { status: 'abordado' });
    s.remove('p1');
    expect(s.get('p1')).toBeNull();
    expect(() => s.remove('p1')).toThrow(/não encontrado/);
  });
});

describe('ajustes e buscas', () => {
  it('ajustes começam no padrão e salvam parcial', () => {
    const st = createSettingsService({ db: openDb(':memory:') });
    expect(st.isEmpty()).toBe(true);
    expect(st.get()).toEqual(DEFAULT_SETTINGS);
    expect(st.update({ myName: 'Nathan', minRating: 4.5 })).toMatchObject({ myName: 'Nathan', minRating: 4.5, price: '197' });
    expect(st.isEmpty()).toBe(false);
  });

  it('histórico de buscas em ordem decrescente', () => {
    const se = createSearchesService({ db: openDb(':memory:') });
    se.record({ query: 'barbearia em Parnaíba', results: 20, requests: 1 });
    se.record({ query: 'pizzaria em Teresina', kind: 'varredura', results: 80, requests: 21 });
    const l = se.list(10);
    expect(l.map((x) => x.query)).toEqual(['pizzaria em Teresina', 'barbearia em Parnaíba']);
    expect(l[0]).toMatchObject({ kind: 'varredura', requests: 21, fromCache: false });
  });
});

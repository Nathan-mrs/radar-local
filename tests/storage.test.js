import { describe, it, expect } from 'vitest';
import { readLegacy, finishLegacyMigration } from '../src/lib/storage.js';

function fakeStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    keys: () => [...m.keys()],
  };
}

describe('migração do funil antigo (localStorage → API)', () => {
  it('lê só os dados do usuário, sem nome/telefone do Google', () => {
    const st = fakeStorage({
      'radar.crm.v1': JSON.stringify({
        ChIJabc123: { name: 'Barbearia X', phone: '(86) 99999-1234', status: 'abordado', notes: 'ligar', previewUrl: 'https://x.netlify.app', history: [{ status: 'abordado', at: '2026-01-01' }] },
        'id inválido!': { status: 'novo' },
      }),
      'radar.settings.v1': JSON.stringify({ myName: 'Nathan' }),
    });
    const legacy = readLegacy(st);
    expect(legacy.leads).toEqual([
      { placeId: 'ChIJabc123', status: 'abordado', notes: 'ligar', previewUrl: 'https://x.netlify.app', updatedAt: undefined, history: [{ status: 'abordado', at: '2026-01-01' }] },
    ]);
    expect(JSON.stringify(legacy)).not.toMatch(/Barbearia X|99999/);
    expect(legacy.settings).toEqual({ myName: 'Nathan' });
  });

  it('depois de importar, apaga a cópia antiga e não importa de novo', () => {
    const st = fakeStorage({ 'radar.crm.v1': JSON.stringify({ a1: { status: 'novo' } }) });
    expect(readLegacy(st)).not.toBeNull();
    finishLegacyMigration(st);
    expect(st.keys()).toEqual(['radar.migrado-para-api.v2']);
    expect(readLegacy(st)).toBeNull();
  });

  it('navegador sem nada antigo → null', () => {
    expect(readLegacy(fakeStorage())).toBeNull();
  });
});

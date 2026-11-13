// O funil e os ajustes agora ficam no BANCO do servidor (SQLite).
// Este arquivo só cuida da migração única do funil antigo, que ficava no localStorage do navegador.

const KEY_CRM = 'radar.crm.v1';
const KEY_SETTINGS = 'radar.settings.v1';
const KEY_MIGRATED = 'radar.migrado-para-api.v2';

export const STAGES = [
  { id: 'novo', label: 'Novo', color: '#a1a1aa' },
  { id: 'abordado', label: 'Abordado', color: '#60a5fa' },
  { id: 'respondeu', label: 'Respondeu', color: '#facc15' },
  { id: 'proposta', label: 'Proposta enviada', color: '#c084fc' },
  { id: 'fechado', label: 'Fechado', color: '#22c55e' },
  { id: 'perdido', label: 'Perdido', color: '#f87171' },
];

export const DEFAULT_SETTINGS = {
  myName: '',
  myBusiness: '',
  price: '197',
  setup: '0',
  minRating: 4.3,
  minReviews: 20,
  siteFilter: 'sem-site-ou-social',
  onlyMobile: false,
};

function read(storage, key) {
  try {
    return JSON.parse(storage.getItem(key));
  } catch {
    return null;
  }
}

/**
 * Dados antigos do navegador para importar, ou null se não há nada (ou já foi importado).
 * Só vai o que é seu: status, notas, link da prévia e histórico. Nome/telefone do Google ficam de fora.
 */
export function readLegacy(storage = globalThis.localStorage) {
  try {
    if (!storage || storage.getItem(KEY_MIGRATED)) return null;
    const crm = read(storage, KEY_CRM) || {};
    const settings = read(storage, KEY_SETTINGS);
    const leads = Object.entries(crm)
      .filter(([id]) => /^[A-Za-z0-9_-]+$/.test(id))
      .map(([placeId, e]) => ({
        placeId,
        status: e.status,
        notes: typeof e.notes === 'string' ? e.notes : undefined,
        previewUrl: /^https?:\/\//i.test(e.previewUrl || '') ? e.previewUrl : undefined,
        updatedAt: e.updatedAt,
        history: Array.isArray(e.history) ? e.history.filter((h) => h?.status).map((h) => ({ status: h.status, at: h.at })) : undefined,
      }));
    if (!leads.length && !settings) {
      storage.setItem(KEY_MIGRATED, new Date().toISOString());
      return null;
    }
    return { leads, settings: settings || undefined };
  } catch {
    return null;
  }
}

/** Depois de importar com sucesso: marca como migrado e APAGA a cópia antiga (tinha nome/telefone do Google). */
export function finishLegacyMigration(storage = globalThis.localStorage) {
  try {
    storage.setItem(KEY_MIGRATED, new Date().toISOString());
    storage.removeItem(KEY_CRM);
    storage.removeItem(KEY_SETTINGS);
  } catch {
    /* sem storage disponível */
  }
}

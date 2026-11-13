// Pequenos repositórios: histórico de buscas, ajustes e contador de uso no SQLite.
import fs from 'node:fs';

/** Histórico das SUAS buscas (texto digitado, quantidade e custo). Não guarda resultados do Google. */
export function createSearchesService({ db, now = () => new Date() }) {
  const ins = db.prepare('INSERT INTO searches (query, kind, results, requests, from_cache, created_at) VALUES (?, ?, ?, ?, ?, ?)');
  const list = db.prepare('SELECT * FROM searches ORDER BY id DESC LIMIT ?');
  return {
    record({ query, kind = 'normal', results = 0, requests = 0, fromCache = false }) {
      ins.run(query, kind, results, requests, fromCache ? 1 : 0, now().toISOString());
    },
    list(limit = 20) {
      return list.all(limit).map((r) => ({
        id: r.id,
        query: r.query,
        kind: r.kind,
        results: r.results,
        requests: r.requests,
        fromCache: Boolean(r.from_cache),
        createdAt: r.created_at,
      }));
    },
  };
}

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

/** Ajustes (chave → JSON). */
export function createSettingsService({ db }) {
  const all = db.prepare('SELECT key, value FROM settings');
  const put = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  const count = db.prepare('SELECT COUNT(*) AS n FROM settings');
  return {
    get() {
      const saved = Object.fromEntries(all.all().map((r) => [r.key, JSON.parse(r.value)]));
      return { ...DEFAULT_SETTINGS, ...saved };
    },
    update(patch) {
      for (const [k, v] of Object.entries(patch)) if (v !== undefined) put.run(k, JSON.stringify(v));
      return this.get();
    },
    isEmpty: () => count.get().n === 0,
  };
}

/** Contador de uso no SQLite (mesma interface do store JSON da Fase 1). */
export function createSqliteUsageStore(db) {
  const add = db.prepare('INSERT INTO usage (day, type, count) VALUES (?, ?, ?) ON CONFLICT(day, type) DO UPDATE SET count = count + excluded.count');
  const byPrefix = db.prepare("SELECT day, type, count FROM usage WHERE day LIKE ? || '%'");
  return {
    add: (day, type, n) => add.run(day, type, n),
    byPrefix(prefix) {
      const out = {};
      for (const r of byPrefix.all(prefix)) (out[r.day] ||= {})[r.type] = r.count;
      return out;
    },
  };
}

/** Migra o data/usage.json da Fase 1 para o banco (uma vez) e renomeia o arquivo. */
export function importUsageJson(db, file) {
  if (!fs.existsSync(file)) return 0;
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const store = createSqliteUsageStore(db);
  let n = 0;
  for (const [day, types] of Object.entries(data.days || {})) {
    for (const [type, count] of Object.entries(types)) {
      store.add(day, type, count);
      n++;
    }
  }
  fs.renameSync(file, `${file}.migrado`);
  return n;
}

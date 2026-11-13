// Banco SQLite com o módulo nativo do Node (node:sqlite) — sem compilação nativa no Windows.
// Termos do Google: do Places guardamos SÓ o place_id. Nome, telefone, endereço etc. NÃO vão para o banco.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Migrações em ordem. Cada uma roda uma única vez (controle por PRAGMA user_version).
 * Para mudar o banco no futuro: ADICIONE uma nova entrada no fim; nunca edite as antigas.
 */
export const MIGRATIONS = [
  // 1 — estrutura inicial
  `
  CREATE TABLE leads (
    place_id     TEXT PRIMARY KEY,               -- único dado do Google guardado indefinidamente
    status       TEXT NOT NULL DEFAULT 'novo',
    notes        TEXT NOT NULL DEFAULT '',
    preview_url  TEXT,
    follow_up_at TEXT,                            -- AAAA-MM-DD "voltar a falar em" (Fase 4)
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL
  );
  CREATE INDEX idx_leads_status ON leads(status);

  CREATE TABLE lead_history (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    place_id    TEXT NOT NULL REFERENCES leads(place_id) ON DELETE CASCADE,
    from_status TEXT,
    to_status   TEXT NOT NULL,
    changed_at  TEXT NOT NULL
  );
  CREATE INDEX idx_history_place ON lead_history(place_id);

  CREATE TABLE searches (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    query      TEXT NOT NULL,                    -- o texto que VOCÊ digitou
    kind       TEXT NOT NULL DEFAULT 'normal',   -- normal | varredura
    results    INTEGER NOT NULL DEFAULT 0,
    requests   INTEGER NOT NULL DEFAULT 0,
    from_cache INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE INDEX idx_searches_created ON searches(created_at);

  CREATE TABLE usage (
    day   TEXT NOT NULL,                         -- AAAA-MM-DD (hora local)
    type  TEXT NOT NULL,                         -- busca | detalhes | detalhes_basicos | geocodificacao | ids_gratis
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, type)
  );

  CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL                          -- JSON
  );
  `,
];

/** Abre (ou cria) o banco e aplica as migrações pendentes. Use ':memory:' nos testes. */
export function openDb(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON;');
  if (file !== ':memory:') db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 3000;');
  migrate(db);
  return db;
}

export function migrate(db) {
  const current = db.prepare('PRAGMA user_version').get().user_version;
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw new Error(`Falha ao atualizar o banco para a versão ${v + 1}: ${e.message}`);
    }
  }
}

/** Executa fn dentro de uma transação. */
export function tx(db, fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

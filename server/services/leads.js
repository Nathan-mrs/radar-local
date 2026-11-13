// Mini CRM: leads no banco (só place_id + o que VOCÊ escreve) e histórico de status.
import { tx } from '../db/index.js';
import { AppError } from '../lib/errors.js';

export const STATUSES = ['novo', 'abordado', 'respondeu', 'proposta', 'fechado', 'perdido'];
export const STATUS_LABEL = {
  novo: 'Novo',
  abordado: 'Abordado',
  respondeu: 'Respondeu',
  proposta: 'Proposta enviada',
  fechado: 'Fechado',
  perdido: 'Perdido',
};

const rowToLead = (r, history = []) => ({
  placeId: r.place_id,
  status: r.status,
  notes: r.notes,
  previewUrl: r.preview_url,
  followUpAt: r.follow_up_at,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  history,
});

/** Link do Google Maps montado só com o place_id (permitido guardar/exportar). */
export const mapsLinkFor = (placeId) => `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(placeId)}`;

export function createLeadsService({ db, provider, now = () => new Date() }) {
  const q = {
    all: db.prepare('SELECT * FROM leads ORDER BY updated_at DESC'),
    one: db.prepare('SELECT * FROM leads WHERE place_id = ?'),
    historyAll: db.prepare('SELECT place_id, from_status, to_status, changed_at FROM lead_history ORDER BY id'),
    historyOf: db.prepare('SELECT place_id, from_status, to_status, changed_at FROM lead_history WHERE place_id = ? ORDER BY id'),
    insert: db.prepare(
      `INSERT INTO leads (place_id, status, notes, preview_url, follow_up_at, created_at, updated_at)
       VALUES (:place_id, :status, :notes, :preview_url, :follow_up_at, :created_at, :updated_at)`
    ),
    update: db.prepare(
      `UPDATE leads SET status = :status, notes = :notes, preview_url = :preview_url, follow_up_at = :follow_up_at, updated_at = :updated_at
       WHERE place_id = :place_id`
    ),
    addHistory: db.prepare('INSERT INTO lead_history (place_id, from_status, to_status, changed_at) VALUES (?, ?, ?, ?)'),
    remove: db.prepare('DELETE FROM leads WHERE place_id = ?'),
  };

  const hist = (r) => ({ from: r.from_status, to: r.to_status, at: r.changed_at });

  const service = {
    list() {
      const byId = new Map();
      for (const h of q.historyAll.all()) {
        if (!byId.has(h.place_id)) byId.set(h.place_id, []);
        byId.get(h.place_id).push(hist(h));
      }
      return q.all.all().map((r) => rowToLead(r, byId.get(r.place_id) || []));
    },

    get(placeId) {
      const r = q.one.get(placeId);
      return r ? rowToLead(r, q.historyOf.all(placeId).map(hist)) : null;
    },

    /** Cria o lead se não existir e aplica as mudanças. Mudança de status entra no histórico. */
    upsert(placeId, patch = {}) {
      const at = now().toISOString();
      tx(db, () => {
        const old = q.one.get(placeId);
        if (!old) {
          const status = patch.status || 'novo';
          q.insert.run({
            place_id: placeId,
            status,
            notes: patch.notes ?? '',
            preview_url: patch.previewUrl ?? null,
            follow_up_at: patch.followUpAt ?? null,
            created_at: at,
            updated_at: at,
          });
          q.addHistory.run(placeId, null, status, at);
          return;
        }
        const next = {
          place_id: placeId,
          status: patch.status ?? old.status,
          notes: patch.notes ?? old.notes,
          preview_url: patch.previewUrl !== undefined ? patch.previewUrl : old.preview_url,
          follow_up_at: patch.followUpAt !== undefined ? patch.followUpAt : old.follow_up_at,
          updated_at: at,
        };
        q.update.run(next);
        if (next.status !== old.status) q.addHistory.run(placeId, old.status, next.status, at);
      });
      return service.get(placeId);
    },

    remove(placeId) {
      const r = q.remove.run(placeId);
      if (!r.changes) throw new AppError('Lead não encontrado.', { status: 404, code: 'LEAD_NAO_ENCONTRADO' });
    },

    /**
     * Importa o funil antigo do localStorage. Só traz o que é SEU (status, notas, prévia, histórico);
     * nome/telefone salvos no navegador são descartados. Leads que já existem não são sobrescritos.
     */
    importLegacy(entries) {
      let imported = 0;
      let skipped = 0;
      tx(db, () => {
        for (const e of entries) {
          if (q.one.get(e.placeId)) {
            skipped++;
            continue;
          }
          const created = e.history?.[0]?.at || e.updatedAt || now().toISOString();
          const updated = e.updatedAt || created;
          const status = STATUSES.includes(e.status) ? e.status : 'novo';
          q.insert.run({
            place_id: e.placeId,
            status,
            notes: e.notes || '',
            preview_url: e.previewUrl || null,
            follow_up_at: null,
            created_at: created,
            updated_at: updated,
          });
          let prev = null;
          const history = e.history?.length ? e.history : [{ status, at: created }];
          for (const h of history) {
            if (!STATUSES.includes(h.status)) continue;
            q.addHistory.run(e.placeId, prev, h.status, h.at || created);
            prev = h.status;
          }
          imported++;
        }
      });
      return { imported, skipped };
    },

    /**
     * Junta nome/categoria/endereço vindos do Google (Place Details Pro, com cache curto) para exibir o funil.
     * Nada disso é salvo. Se o limite de uso estourar, para e devolve um aviso.
     */
    async withPlaces(leads, { concurrency = 4 } = {}) {
      const out = leads.map((l) => ({ ...l, place: null }));
      let requests = 0;
      let warning;
      let i = 0;
      const worker = async () => {
        while (i < out.length && !warning) {
          const lead = out[i++];
          try {
            const r = await provider.basicDetails(lead.placeId);
            requests += r.requests;
            const p = r.place;
            lead.place = p && {
              name: p.name,
              category: p.category,
              address: p.address,
              shortAddress: p.shortAddress,
              lat: p.lat,
              lng: p.lng,
              mapsUrl: p.mapsUrl,
            };
          } catch (e) {
            if (e.code === 'LIMITE_DIARIO' || e.code === 'LIMITE_MENSAL') {
              warning = `${e.message} Alguns nomes do funil não foram carregados.`;
              return;
            }
            lead.placeError = e.message;
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(concurrency, out.length) }, worker));
      return { leads: out, requests, warning };
    },

    /** CSV só com dados seus + link do Maps pelo place_id (os termos do Google não permitem exportar o conteúdo do Places). */
    toCsv(leads = service.list()) {
      const head = ['place_id', 'link_google_maps', 'status', 'anotacoes', 'voltar_a_falar_em', 'previa', 'criado_em', 'atualizado_em'];
      const cell = (v) => {
        let s = String(v ?? '');
        if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // evita injeção de fórmula no Excel
        return `"${s.replace(/"/g, '""')}"`;
      };
      const rows = leads.map((l) =>
        [l.placeId, mapsLinkFor(l.placeId), STATUS_LABEL[l.status] || l.status, l.notes, l.followUpAt, l.previewUrl, l.createdAt, l.updatedAt]
          .map(cell)
          .join(';')
      );
      return `﻿${[head.join(';'), ...rows].join('\r\n')}\r\n`;
    },
  };
  return service;
}

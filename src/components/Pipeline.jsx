import { STAGES } from '../lib/storage.js';

function toCsv(rows) {
  const head = ['nome', 'categoria', 'cidade', 'telefone', 'status', 'previa', 'anotacoes', 'atualizado'];
  const q = (v = '') => `"${String(v).replace(/"/g, '""')}"`;
  return [head.join(';'), ...rows.map((r) => [r.name, r.category, r.city, r.phone, r.status, r.previewUrl, r.notes, r.updatedAt].map(q).join(';'))].join('\n');
}

export default function Pipeline({ crm, settings, onOpen, onUpdate }) {
  const entries = Object.entries(crm).map(([id, e]) => ({ id, ...e }));
  const closed = entries.filter((e) => e.status === 'fechado').length;
  const price = Number(settings.price || 0);
  const contacted = entries.filter((e) => e.status && e.status !== 'novo').length;
  const replied = entries.filter((e) => ['respondeu', 'proposta', 'fechado'].includes(e.status)).length;

  const exportCsv = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + toCsv(entries)], { type: 'text/csv;charset=utf-8' }));
    a.download = 'funil-radar-local.csv';
    a.click();
  };

  return (
    <div className="pipeline wrap">
      <div className="kpis big">
        <div><b>{entries.length}</b><span>leads no funil</span></div>
        <div><b>{contacted}</b><span>abordados</span></div>
        <div><b>{contacted ? Math.round((replied / contacted) * 100) : 0}%</b><span>taxa de resposta</span></div>
        <div><b>{closed}</b><span>fechados</span></div>
        <div className="mrr"><b>R$ {(closed * price).toLocaleString('pt-BR')}</b><span>receita recorrente/mês</span></div>
      </div>
      <div className="row end"><button onClick={exportCsv} disabled={!entries.length}>Exportar CSV</button></div>

      {!entries.length && <p className="empty">Seu funil está vazio. Abra um negócio na busca e marque um status (ou mande a mensagem) que ele aparece aqui.</p>}

      <div className="board">
        {STAGES.map((st) => {
          const col = entries.filter((e) => (e.status || 'novo') === st.id).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
          return (
            <div className="col" key={st.id}>
              <h4 style={{ '--c': st.color }}><i />{st.label} <span className="muted">{col.length}</span></h4>
              {col.map((e) => (
                <div className="mini" key={e.id}>
                  <button className="link" onClick={() => onOpen(e)}>{e.name}</button>
                  <p className="muted small">{e.category} · {e.city}</p>
                  {e.notes && <p className="small note">{e.notes}</p>}
                  <select value={e.status || 'novo'} onChange={(ev) => onUpdate({ id: e.id, name: e.name }, { status: ev.target.value })}>
                    {STAGES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                  </select>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

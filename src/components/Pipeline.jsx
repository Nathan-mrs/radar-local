import { useEffect, useState } from 'react';
import { STAGES } from '../lib/storage.js';
import { cityFromAddress } from '../lib/leads.js';
import ErrorBox from './ErrorBox.jsx';

/**
 * Funil (mini CRM). O banco guarda só o place_id + o que você escreveu.
 * Nome e endereço vêm do Google ao abrir esta tela (Place Details Pro, com cache de 15 min no servidor).
 */
export default function Pipeline({ crm, settings, ready, loadPlaces, onUsage, onOpen, onUpdate, onRemove }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [info, setInfo] = useState('');

  const entries = Object.values(crm);
  const count = entries.length;

  useEffect(() => {
    if (!ready || !count) return;
    let alive = true;
    setLoading(true);
    setError(null);
    loadPlaces()
      .then((r) => {
        if (!alive) return;
        onUsage?.(r.usage);
        const parts = [];
        if (r.requests) parts.push(`Nomes carregados do Google: ${r.requests} requisição(ões) baratas (Place Details Pro).`);
        if (r.warning) parts.push(`⚠ ${r.warning}`);
        setInfo(parts.join(' '));
      })
      .catch((e) => alive && setError(e))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // Recarrega só ao abrir o funil ou quando entra/sai um lead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, count]);

  const closed = entries.filter((e) => e.status === 'fechado').length;
  const price = Number(String(settings.price || 0).replace(',', '.'));
  const contacted = entries.filter((e) => e.status && e.status !== 'novo').length;
  const replied = entries.filter((e) => ['respondeu', 'proposta', 'fechado'].includes(e.status)).length;

  const remove = async (e) => {
    if (!window.confirm(`Tirar "${e.place?.name || 'este lead'}" do funil? As anotações e o histórico serão apagados.`)) return;
    try {
      await onRemove(e.placeId);
    } catch (err) {
      setError(err);
    }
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
      <div className="row end">
        {loading && <span className="muted small">Carregando nomes…</span>}
        <a className={`btn ${entries.length ? '' : 'disabled'}`} href="/api/leads/export.csv" download title="Exporta status, anotações, prévia e o link do Google Maps de cada lead">
          Exportar CSV
        </a>
      </div>
      {info && <p className="muted small">{info}</p>}
      <ErrorBox error={error} />

      {!ready && <p className="empty">Carregando seu funil…</p>}
      {ready && !entries.length && <p className="empty">Seu funil está vazio. Abra um negócio na busca e marque um status (ou mande a mensagem) que ele aparece aqui.</p>}

      <div className="board">
        {STAGES.map((st) => {
          const col = entries.filter((e) => (e.status || 'novo') === st.id).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
          return (
            <div className="col" key={st.id}>
              <h4 style={{ '--c': st.color }}><i />{st.label} <span className="muted">{col.length}</span></h4>
              {col.map((e) => (
                <div className="mini" key={e.placeId}>
                  <button className="link" onClick={() => onOpen(e)}>
                    {e.place?.name || (e.placeError ? 'Negócio indisponível' : loading ? 'Carregando…' : 'Sem nome')}
                  </button>
                  {e.place && <p className="muted small">{[e.place.category, cityFromAddress(e.place.address)].filter(Boolean).join(' · ')}</p>}
                  {e.placeError && <p className="err small">{e.placeError}</p>}
                  {e.followUpAt && <p className="small warn">Voltar a falar: {e.followUpAt.split('-').reverse().join('/')}</p>}
                  {e.notes && <p className="small note">{e.notes}</p>}
                  <div className="row mini-actions">
                    <select value={e.status || 'novo'} onChange={(ev) => onUpdate({ placeId: e.placeId }, { status: ev.target.value })}>
                      {STAGES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                    </select>
                    <button className="icon" title="Tirar do funil" aria-label="Tirar do funil" onClick={() => remove(e)}>✕</button>
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

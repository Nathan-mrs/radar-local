import { fmtUsd } from '../lib/api.js';

/** Mostra a estimativa da varredura e pede confirmação antes de gastar requisições. */
export default function SweepConfirm({ plan, opts, mode, busy, onChange, onConfirm, onCancel }) {
  const e = plan.estimate;
  const left = Math.min(e.remaining.daily ?? Infinity, e.remaining.monthly ?? Infinity);
  const tooMany = left < e.minRequests;
  return (
    <div className="modal-bg" onClick={onCancel}>
      <div className="modal" onClick={(ev) => ev.stopPropagation()}>
        <h3>Varredura de “{plan.term}”</h3>
        <p className="muted small">
          {plan.cityName} · área de ~{plan.grid.areaKm2} km² dividida em {plan.grid.rows} × {plan.grid.cols} células de ~{plan.grid.cellKm} km.
          Cada célula é uma busca separada, e os resultados repetidos são juntados.
        </p>
        {plan.grid.enlarged && <p className="warn small">A cidade é grande: aumentei o tamanho da célula para não passar do máximo de células (SWEEP_MAX_CELLS).</p>}

        <div className="kpis">
          <div>
            <b>{e.cells}</b>
            <span>células</span>
          </div>
          <div>
            <b>{e.minRequests === e.maxRequests ? e.minRequests : `${e.minRequests}–${e.maxRequests}`}</b>
            <span>requisições</span>
          </div>
          <div>
            <b>{mode === 'demo' ? 'grátis' : `~${fmtUsd(e.maxCostUsd)}`}</b>
            <span>{mode === 'demo' ? 'modo demo' : 'custo máx. estimado'}</span>
          </div>
        </div>

        <div className="filter-row">
          <label>
            Célula (km){' '}
            <select value={opts.cellKm} onChange={(ev) => onChange({ cellKm: Number(ev.target.value) })} disabled={busy}>
              <option value={1.5}>1,5 (mais detalhe)</option>
              <option value={2.5}>2,5</option>
              <option value={3}>3</option>
              <option value={5}>5 (mais barato)</option>
            </select>
          </label>
          <label>
            Páginas por célula{' '}
            <select value={opts.pagesPerCell} onChange={(ev) => onChange({ pagesPerCell: Number(ev.target.value) })} disabled={busy}>
              <option value={1}>1 (até 20)</option>
              <option value={2}>2 (até 40)</option>
              <option value={3}>3 (até 60)</option>
            </select>
          </label>
        </div>

        {mode !== 'demo' && (
          <p className="muted small">
            Restam {e.remaining.daily ?? '∞'} hoje e {e.remaining.monthly ?? '∞'} no mês dentro dos seus limites. A segunda e a terceira página só são buscadas
            quando a célula tem mais de 20 resultados.
          </p>
        )}
        {tooMany && <p className="err small">Não cabe nos seus limites. Aumente a célula ou o limite no .env.</p>}

        <div className="row end">
          <button onClick={onCancel} disabled={busy}>
            Cancelar
          </button>
          <button className="primary" onClick={onConfirm} disabled={busy || tooMany}>
            {busy ? 'Varrendo…' : `Confirmar e gastar até ${e.maxRequests} req.`}
          </button>
        </div>
      </div>
    </div>
  );
}

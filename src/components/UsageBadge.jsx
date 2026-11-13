import { fmtUsd } from '../lib/api.js';

/** Indicador do topo: modo + "Uso do Google hoje / no mês" com custo estimado. */
export default function UsageBadge({ status, onClick }) {
  if (status.mode === 'offline') return <span className="mode mode-offline">Servidor desligado</span>;
  if (status.mode === 'demo') {
    return (
      <button className="mode mode-demo" onClick={onClick} title="Clique para configurar a chave do Google">
        Modo demo (dados fictícios)
      </button>
    );
  }
  if (status.mode !== 'live') return <span className="mode">…</span>;
  const u = status.usage;
  const pctDay = u.limits.daily ? u.today.total / u.limits.daily : 0;
  const cls = pctDay >= 1 ? 'mode-offline' : pctDay >= 0.8 ? 'mode-demo' : 'mode-live';
  return (
    <button
      className={`mode ${cls}`}
      onClick={onClick}
      title={`Requisições pagas ao Google. Custo ESTIMADO, sem descontar a cota grátis: ${fmtUsd(u.month.costUsd)} no mês. Clique para detalhes.`}
    >
      Google · hoje {u.today.total}/{u.limits.daily || '∞'} · mês {u.month.total}/{u.limits.monthly || '∞'} · ~{fmtUsd(u.month.costUsd)}
    </button>
  );
}

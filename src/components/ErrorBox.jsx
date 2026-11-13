/** Mostra um erro da API com a dica do que fazer e o link (ex.: para o console do Google). */
export default function ErrorBox({ error, onRetry }) {
  if (!error) return null;
  const e = typeof error === 'string' ? { message: error } : error;
  return (
    <div className="errbox" role="alert">
      <b>{e.message}</b>
      {e.hint && <span>{e.hint}</span>}
      <div className="row">
        {e.link && (
          <a className="btn" href={e.link} target="_blank" rel="noreferrer">
            Abrir no console ↗
          </a>
        )}
        {onRetry && <button onClick={onRetry}>Tentar de novo</button>}
      </div>
    </div>
  );
}

import { useState } from 'react';
import { api, fmtUsd, USAGE_LABEL } from '../lib/api.js';

const C = 'https://console.cloud.google.com';
const STEPS = [
  ['Crie (ou escolha) um projeto no Google Cloud.', `${C}/projectcreate`, 'Criar projeto'],
  ['Ative o faturamento no projeto. O Google exige cartão mesmo dentro da cota gratuita mensal.', `${C}/billing`, 'Faturamento'],
  ['Ative a "Places API (New)". Atenção: é a "New", não a "Places API" antiga.', `${C}/apis/library/places.googleapis.com`, 'Ativar a API'],
  ['Em Credenciais, clique em "Criar credenciais → Chave de API".', `${C}/apis/credentials`, 'Credenciais'],
  [
    'Restrinja a chave: em "Restrições de API" escolha só a Places API (New). Em "Restrições de aplicativo" use "Nenhuma" (uso local) ou "Endereços IP" (servidor). NÃO use "Sites/referenciadores": a chamada sai do servidor e seria bloqueada.',
    `${C}/apis/credentials`,
    'Restringir chave',
  ],
  ['Defina um orçamento com alerta e, se quiser, limite a cota diária da API para nunca ter surpresa.', `${C}/billing/budgets`, 'Orçamentos'],
  ['Cole a chave no arquivo .env (GOOGLE_PLACES_API_KEY=...), reinicie o "npm run dev" e clique em "Testar chave" aqui.', null, null],
];

export default function GoogleSetup({ status, onRefresh }) {
  const [health, setHealth] = useState(null);
  const [testing, setTesting] = useState(false);

  const test = async () => {
    setTesting(true);
    try {
      setHealth(await api.get('/api/health/google'));
    } catch (e) {
      setHealth({ ok: false, message: e.message, hint: e.hint });
    } finally {
      setTesting(false);
      onRefresh?.();
    }
  };

  const u = status.usage;

  return (
    <div className="stack">
      <div className={`health ${health ? (health.ok ? 'health-ok' : 'health-bad') : ''}`}>
        <div>
          <b>{status.mode === 'live' ? 'Chave configurada' : status.mode === 'demo' ? 'Sem chave: modo demo' : 'Servidor desligado'}</b>
          <p className="muted small">
            O teste usa a chamada mais barata da API (Text Search “IDs Only”), que é <b>gratuita</b>.
          </p>
        </div>
        <button className="primary" onClick={test} disabled={testing || status.mode === 'offline'}>
          {testing ? 'Testando…' : 'Testar chave'}
        </button>
      </div>

      {health && (
        <div className={health.ok ? 'okbox' : 'errbox'}>
          <b>{health.ok ? '✓ ' : ''}{health.message}</b>
          {health.hint && <span>{health.hint}</span>}
          {health.link && (
            <a className="btn" href={health.link} target="_blank" rel="noreferrer">
              Resolver no console ↗
            </a>
          )}
        </div>
      )}

      {u && status.mode === 'live' && (
        <div>
          <h4>Uso do Google</h4>
          <table className="usage">
            <thead>
              <tr>
                <th>Tipo</th>
                <th>Hoje</th>
                <th>Mês</th>
                <th>US$/mil</th>
              </tr>
            </thead>
            <tbody>
              {Object.keys(USAGE_LABEL).map((t) => (
                <tr key={t}>
                  <td title={u.pricing[t]?.sku}>{USAGE_LABEL[t]}</td>
                  <td>{u.today.byType[t] || 0}</td>
                  <td>{u.month.byType[t] || 0}</td>
                  <td>{u.pricing[t]?.usdPer1000 || 'grátis'}</td>
                </tr>
              ))}
              <tr className="total">
                <td>Total pago</td>
                <td>
                  {u.today.total}/{u.limits.daily || '∞'}
                </td>
                <td>
                  {u.month.total}/{u.limits.monthly || '∞'}
                </td>
                <td />
              </tr>
            </tbody>
          </table>
          <p className="muted small">
            Custo <b>estimado</b> no mês: {fmtUsd(u.month.costUsd)} sem descontar a cota grátis · {fmtUsd(u.month.costAfterFreeUsd)} descontando a cota
            grátis de cada SKU. É só uma estimativa com base na tabela do seu .env; o valor real está no faturamento do Google.{' '}
            <a href={u.pricingUrl} target="_blank" rel="noreferrer">
              Preços oficiais ↗
            </a>
          </p>
          <p className="muted small">Limites ajustáveis no .env: DAILY_REQUEST_LIMIT e MONTHLY_REQUEST_LIMIT.</p>
        </div>
      )}

      <div>
        <h4>Passo a passo da chave</h4>
        <ol className="steps">
          {STEPS.map(([text, link, label], i) => (
            <li key={i}>
              <span>{text}</span>
              {link && (
                <a href={link} target="_blank" rel="noreferrer">
                  {label} ↗
                </a>
              )}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

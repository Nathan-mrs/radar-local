// Traduz os erros da Google API para mensagens claras em português, dizendo o que fazer.
import { AppError } from '../../lib/errors.js';

const CONSOLE = 'https://console.cloud.google.com';
export const LINKS = {
  library: `${CONSOLE}/apis/library/places.googleapis.com`,
  credentials: `${CONSOLE}/apis/credentials`,
  billing: `${CONSOLE}/billing`,
  quotas: `${CONSOLE}/apis/api/places.googleapis.com/quotas`,
};

/** Extrai o "reason" do ErrorInfo (ex.: API_KEY_INVALID, SERVICE_DISABLED). */
export function errorReason(body) {
  const details = body?.error?.details || [];
  return details.find((d) => d?.reason)?.reason || null;
}

export function explainGoogleError(status, body = {}) {
  const reason = errorReason(body);
  const gStatus = body?.error?.status || '';
  const raw = body?.error?.message || '';
  const msg = raw.toLowerCase();
  const activationUrl = (body?.error?.details || []).find((d) => d?.metadata?.activationUrl)?.metadata?.activationUrl;

  const make = (code, message, hint, link, httpStatus) =>
    new AppError(message, {
      status: httpStatus,
      code,
      hint,
      link,
      details: { googleStatus: gStatus, reason, googleMessage: raw },
    });

  if (reason === 'API_KEY_INVALID' || msg.includes('api key not valid')) {
    return make(
      'CHAVE_INVALIDA',
      'A chave do Google é inválida.',
      'Confira se copiou a chave inteira para GOOGLE_PLACES_API_KEY no .env (sem espaços nem aspas) e reinicie o servidor.',
      LINKS.credentials,
      401
    );
  }
  if (reason === 'SERVICE_DISABLED' || msg.includes('has not been used in project') || msg.includes('it is disabled')) {
    return make(
      'API_DESATIVADA',
      'A Places API (New) não está ativada no seu projeto do Google Cloud.',
      'Ative a "Places API (New)" (não a antiga "Places API") e espere de 1 a 5 minutos.',
      activationUrl || LINKS.library,
      403
    );
  }
  if (reason === 'BILLING_DISABLED' || msg.includes('billing')) {
    return make(
      'FATURAMENTO_DESATIVADO',
      'O faturamento não está ativado no projeto do Google Cloud.',
      'Vincule uma conta de faturamento ao projeto. Mesmo dentro da cota gratuita, o Google exige cartão cadastrado.',
      LINKS.billing,
      403
    );
  }
  if (reason === 'API_KEY_HTTP_REFERRER_BLOCKED' || msg.includes('referer') || msg.includes('referrer')) {
    return make(
      'CHAVE_RESTRITA_DOMINIO',
      'A chave está restrita a sites (referenciadores HTTP) e por isso recusa chamadas do servidor.',
      'Em Credenciais, troque a restrição de aplicativo para "Endereços IP" (com o IP do servidor) ou "Nenhuma". Mantenha a restrição de API só para a Places API (New).',
      LINKS.credentials,
      403
    );
  }
  if (reason === 'API_KEY_IP_ADDRESS_BLOCKED' || msg.includes('ip address')) {
    return make(
      'CHAVE_RESTRITA_IP',
      'A chave está restrita a outro endereço IP.',
      'Em Credenciais, adicione o IP público desta máquina/servidor na restrição da chave (ou remova a restrição de IP para testar localmente).',
      LINKS.credentials,
      403
    );
  }
  if (['API_KEY_SERVICE_BLOCKED', 'API_KEY_ANDROID_APP_BLOCKED', 'API_KEY_IOS_APP_BLOCKED'].includes(reason) || msg.includes('are blocked')) {
    return make(
      'CHAVE_SEM_PERMISSAO',
      'A chave não tem permissão para usar a Places API (New).',
      'Em Credenciais → sua chave → Restrições de API, inclua "Places API (New)".',
      LINKS.credentials,
      403
    );
  }
  if (status === 429 || gStatus === 'RESOURCE_EXHAUSTED' || reason === 'RATE_LIMIT_EXCEEDED') {
    return make(
      'COTA_ESTOURADA',
      'A cota da Places API foi estourada (limite por minuto ou por dia no Google Cloud).',
      'Espere alguns minutos. Se persistir, confira ou aumente as cotas no console.',
      LINKS.quotas,
      429
    );
  }
  if (status === 400) {
    return make('PEDIDO_INVALIDO', `O Google recusou o pedido: ${raw || 'parâmetros inválidos'}`, 'Tente outra busca. Se repetir, é um bug do Radar Local.', undefined, 400);
  }
  if (status === 403) {
    return make('ACESSO_NEGADO', `O Google negou o acesso: ${raw || 'permissão negada'}`, 'Confira a chave, a API ativada e o faturamento no console.', LINKS.credentials, 403);
  }
  if (status === 404) {
    return make('NAO_ENCONTRADO', 'O Google não encontrou esse lugar (pode ter sido removido).', undefined, undefined, 404);
  }
  if (status >= 500) {
    return make('GOOGLE_INDISPONIVEL', 'O Google está instável no momento.', 'Tente de novo em alguns minutos.', undefined, 502);
  }
  return make('ERRO_GOOGLE', raw || `Erro ${status} na Google Places API.`, undefined, undefined, 502);
}

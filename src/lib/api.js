// Cliente da API do Radar Local. Erros viram `ApiError` com mensagem, dica e link vindos do servidor.

export class ApiError extends Error {
  constructor(data = {}, status = 0) {
    super(data.error || data.message || `Erro ${status}`);
    this.status = status;
    this.code = data.code;
    this.hint = data.hint;
    this.link = data.link;
  }
}

async function request(method, url, body) {
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError({ error: 'Não consegui falar com o servidor do Radar Local.', hint: 'Confira se o "npm run dev" está rodando.', code: 'OFFLINE' });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Sessão expirou ou app protegido por senha: avisa o App para mostrar a tela de login.
    if (res.status === 401 && data.code === 'NAO_AUTENTICADO') window.dispatchEvent(new Event('radar:login'));
    throw new ApiError(data, res.status);
  }
  return data;
}

export const api = {
  get: (url) => request('GET', url),
  post: (url, body) => request('POST', url, body ?? {}),
  put: (url, body) => request('PUT', url, body),
  patch: (url, body) => request('PATCH', url, body),
  del: (url) => request('DELETE', url),
};

/** Chama `fn` só depois de `ms` sem novas chamadas (por chave). Usado para salvar enquanto você digita. */
export function createDebouncer(ms = 500) {
  const timers = new Map();
  return (key, fn) => {
    clearTimeout(timers.get(key));
    timers.set(
      key,
      setTimeout(() => {
        timers.delete(key);
        fn();
      }, ms)
    );
  };
}

export const fmtUsd = (n) => `US$ ${Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const USAGE_LABEL = {
  busca: 'Busca (lista)',
  detalhes: 'Detalhes do lead',
  detalhes_basicos: 'Resumo do funil',
  geocodificacao: 'Geocodificação',
  ids_gratis: 'IDs Only (grátis)',
};

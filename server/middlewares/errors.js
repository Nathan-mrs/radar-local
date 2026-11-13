// Tratamento de erros centralizado + 404 da API.
import { AppError } from '../lib/errors.js';

/** Envolve handlers async para que erros caiam no tratador central (Express 4). */
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export function apiNotFound(_req, _res, next) {
  next(new AppError('Rota da API não encontrada.', { status: 404, code: 'ROTA_INEXISTENTE' }));
}

export function errorHandler(log) {
  // eslint-disable-next-line no-unused-vars
  return (err, req, res, _next) => {
    if (err instanceof AppError) {
      if (err.status >= 500) log.error(`${req.method} ${req.originalUrl} → ${err.code}: ${err.message}`);
      return res.status(err.status).json(err.toJSON());
    }
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'JSON inválido no corpo da requisição.', code: 'JSON_INVALIDO' });
    }
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Corpo da requisição grande demais.', code: 'MUITO_GRANDE' });
    }
    log.error(`${req.method} ${req.originalUrl} → erro inesperado`, err);
    res.status(500).json({ error: 'Erro interno no servidor. Veja o terminal para detalhes.', code: 'ERRO_INTERNO' });
  };
}

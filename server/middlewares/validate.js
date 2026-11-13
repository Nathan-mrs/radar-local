// Validação de entrada com zod, com mensagens em português.
import { z } from 'zod';
import { AppError } from '../lib/errors.js';

// Mensagens padrão do zod traduzidas.
z.setErrorMap((issue, ctx) => {
  switch (issue.code) {
    case 'invalid_type':
      return { message: issue.received === 'undefined' ? 'é obrigatório' : `tipo inválido (esperado ${issue.expected})` };
    case 'too_small':
      return { message: issue.type === 'string' ? `precisa ter pelo menos ${issue.minimum} caractere(s)` : `deve ser no mínimo ${issue.minimum}` };
    case 'too_big':
      return { message: issue.type === 'string' ? `pode ter no máximo ${issue.maximum} caracteres` : `deve ser no máximo ${issue.maximum}` };
    case 'invalid_enum_value':
      return { message: `valor inválido (use: ${issue.options.join(', ')})` };
    case 'invalid_string':
      return { message: 'formato inválido' };
    case 'unrecognized_keys':
      return { message: `campo(s) desconhecido(s): ${issue.keys.join(', ')}` };
    default:
      return { message: ctx.defaultError };
  }
});

/**
 * Valida req.body / req.query / req.params. Os valores validados substituem os originais
 * (em req.valid.{body,query,params}).
 */
export function validate(schemas) {
  return (req, _res, next) => {
    req.valid = {};
    for (const part of ['params', 'query', 'body']) {
      if (!schemas[part]) continue;
      const r = schemas[part].safeParse(req[part] ?? {});
      if (!r.success) {
        const fields = r.error.issues.map((i) => `${i.path.join('.') || part}: ${i.message}`);
        return next(
          new AppError(`Dados inválidos — ${fields.join('; ')}`, {
            status: 400,
            code: 'DADOS_INVALIDOS',
            details: { fields: r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) },
          })
        );
      }
      req.valid[part] = r.data;
    }
    next();
  };
}

/** Esquemas reaproveitados pelas rotas. */
export const placeIdSchema = z.string().trim().min(1).max(300).regex(/^[A-Za-z0-9_-]+$/, 'place_id inválido');
export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'use o formato AAAA-MM-DD');

// Proteção simples para quando o app for publicado.
// Se APP_PASSWORD estiver no .env: exige login e guarda a sessão num cookie httpOnly assinado (HMAC).
// Sem APP_PASSWORD: o app fica aberto (uso local).
import crypto from 'node:crypto';
import { AppError } from '../lib/errors.js';

export const COOKIE = 'radar_sessao';

export function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (k) out[k] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

const safeEqual = (a, b) => {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
};

export function createAuth({ password, sessionDays = 30, cookieSecure = 'auto', now = () => Date.now() }) {
  const enabled = Boolean(password);
  // A chave de assinatura deriva da senha: trocar a senha derruba todas as sessões.
  const secret = crypto.createHash('sha256').update(`radar-local:${password}`).digest();
  const sign = (payload) => crypto.createHmac('sha256', secret).update(payload).digest('base64url');

  const issue = () => {
    const exp = String(now() + sessionDays * 86_400_000);
    return `${exp}.${sign(exp)}`;
  };
  const verify = (token) => {
    if (!token || !token.includes('.')) return false;
    const [exp, sig] = token.split('.');
    return safeEqual(sig, sign(exp)) && Number(exp) > now();
  };

  // Freio contra tentativa de adivinhar a senha: 5 erros por IP a cada 15 min.
  const attempts = new Map();
  const tooMany = (ip) => {
    const a = attempts.get(ip);
    if (!a || a.until < now()) return false;
    return a.count >= 5;
  };
  const fail = (ip) => {
    const a = attempts.get(ip);
    if (!a || a.until < now()) attempts.set(ip, { count: 1, until: now() + 15 * 60_000 });
    else a.count++;
  };

  const cookieOpts = (req, maxAgeSec) => {
    const secure = cookieSecure === 'true' || (cookieSecure === 'auto' && (req.secure || req.headers['x-forwarded-proto'] === 'https'));
    return [`Path=/`, 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSec}`, secure ? 'Secure' : null].filter(Boolean).join('; ');
  };

  return {
    enabled,
    isAuthenticated: (req) => !enabled || verify(parseCookies(req.headers.cookie)[COOKIE]),

    /** Bloqueia a API (exceto /api/auth/*) sem sessão válida. */
    middleware() {
      return (req, _res, next) => {
        if (!enabled || !req.path.startsWith('/api') || req.path.startsWith('/api/auth/')) return next();
        if (verify(parseCookies(req.headers.cookie)[COOKIE])) return next();
        next(new AppError('Faça login para continuar.', { status: 401, code: 'NAO_AUTENTICADO' }));
      };
    },

    login(req, res, given) {
      if (!enabled) return { ok: true };
      const ip = req.ip || 'local';
      if (tooMany(ip)) {
        throw new AppError('Muitas tentativas erradas. Espere 15 minutos.', { status: 429, code: 'MUITAS_TENTATIVAS' });
      }
      if (!safeEqual(given, password)) {
        fail(ip);
        throw new AppError('Senha incorreta.', { status: 401, code: 'SENHA_INCORRETA' });
      }
      attempts.delete(ip);
      res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(issue())}; ${cookieOpts(req, sessionDays * 86_400)}`);
      return { ok: true };
    },

    logout(req, res) {
      res.setHeader('Set-Cookie', `${COOKIE}=; ${cookieOpts(req, 0)}`);
      return { ok: true };
    },
  };
}

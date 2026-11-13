// Logs simples: uma linha por chamada da API (método, rota, status e tempo).
// A chave do Google nunca aparece no log (ela só vai no header da chamada ao Google).

export function createLogger(level = 'normal', out = console) {
  const silent = level === 'silencioso';
  const ts = () => new Date().toLocaleTimeString('pt-BR');
  return {
    info: (...a) => !silent && out.log(`[${ts()}]`, ...a),
    warn: (...a) => !silent && out.warn(`[${ts()}] ⚠`, ...a),
    error: (...a) => out.error(`[${ts()}] ✖`, ...a),
    debug: (...a) => level === 'detalhado' && out.log(`[${ts()}]`, ...a),
  };
}

export function requestLogger(log) {
  return (req, res, next) => {
    if (!req.path.startsWith('/api')) return next();
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      const line = `${req.method} ${req.originalUrl.split('?')[0]} ${res.statusCode} ${ms.toFixed(0)}ms`;
      if (res.statusCode >= 500) log.error(line);
      else if (res.statusCode >= 400) log.warn(line);
      else log.debug(line);
    });
    next();
  };
}

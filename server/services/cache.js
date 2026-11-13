// Cache curto em memória (padrão 15 min) para não pagar duas vezes pela mesma busca.
// Termos do Google: o conteúdo do Places NÃO é guardado em disco; some quando expira ou o servidor reinicia.

export function createCache({ ttlMs = 15 * 60_000, max = 500, now = () => Date.now() } = {}) {
  const store = new Map();
  return {
    get(key) {
      const hit = store.get(key);
      if (!hit) return undefined;
      if (hit.expires <= now()) {
        store.delete(key);
        return undefined;
      }
      return hit.value;
    },
    set(key, value, ttl = ttlMs) {
      if (store.size >= max) store.delete(store.keys().next().value); // descarta o mais antigo
      store.set(key, { value, expires: now() + ttl });
      return value;
    },
    clear: () => store.clear(),
    get size() {
      return store.size;
    },
  };
}

// Estado que vem do servidor: login, ajustes e funil (CRM).
// Mudanças aparecem na hora (otimista) e são salvas na API em segundo plano, com debounce enquanto você digita.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, createDebouncer } from './api.js';
import { DEFAULT_SETTINGS, readLegacy, finishLegacyMigration } from './storage.js';

const isUrl = (v) => /^https?:\/\/\S+$/i.test(v || '');

export function useAppData() {
  const [auth, setAuth] = useState({ checked: false, required: false, authenticated: true });
  const [settings, setSettingsState] = useState(DEFAULT_SETTINGS);
  const [crm, setCrm] = useState({}); // placeId → lead (+ place com nome/endereço quando carregado)
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const [notice, setNotice] = useState('');

  const debounce = useRef(createDebouncer(450)).current;
  const pending = useRef({}); // placeId → patch ainda não enviado
  const pendingSettings = useRef({});

  const toMap = (leads, prev = {}) => Object.fromEntries(leads.map((l) => [l.placeId, { ...l, place: l.place ?? prev[l.placeId]?.place }]));

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      // Primeira abertura depois da atualização: importa o funil que estava no navegador.
      const legacy = readLegacy();
      if (legacy) {
        const r = await api.post('/api/leads/import', legacy);
        finishLegacyMigration();
        if (r.imported) setNotice(`Importei ${r.imported} lead(s) do funil antigo do navegador para o banco.`);
      }
      const [s, l] = await Promise.all([api.get('/api/settings'), api.get('/api/leads')]);
      setSettingsState(s.settings);
      setCrm((prev) => toMap(l.leads, prev));
      setReady(true);
    } catch (e) {
      if (e.code !== 'NAO_AUTENTICADO') setLoadError(e);
    }
  }, []);

  useEffect(() => {
    api
      .get('/api/auth/status')
      .then((a) => {
        setAuth({ checked: true, ...a });
        if (a.authenticated) load();
      })
      .catch((e) => {
        setAuth({ checked: true, required: false, authenticated: true });
        setLoadError(e);
      });
    const onLogin = () => setAuth((a) => ({ ...a, required: true, authenticated: false }));
    window.addEventListener('radar:login', onLogin);
    return () => window.removeEventListener('radar:login', onLogin);
  }, [load]);

  const login = async (password) => {
    await api.post('/api/auth/login', { password });
    setAuth((a) => ({ ...a, authenticated: true }));
    await load();
  };
  const logout = async () => {
    await api.post('/api/auth/logout');
    setAuth((a) => ({ ...a, authenticated: false }));
  };

  /** Atualiza um lead (cria no funil se ainda não existe). `place` pode ser o negócio da busca ou o lead. */
  const updateLead = (place, patch) => {
    const id = place.id || place.placeId;
    setCrm((prev) => {
      const old = prev[id] || { placeId: id, status: 'novo', notes: '', history: [], previewUrl: null, followUpAt: null };
      return { ...prev, [id]: { ...old, ...patch, updatedAt: new Date().toISOString() } };
    });
    // O link da prévia só vai para o servidor quando estiver completo (ou vazio).
    const serverPatch = { ...patch };
    if ('previewUrl' in serverPatch && serverPatch.previewUrl && !isUrl(serverPatch.previewUrl)) delete serverPatch.previewUrl;
    if ('previewUrl' in serverPatch && !serverPatch.previewUrl) serverPatch.previewUrl = null;
    if (!Object.keys(serverPatch).length) return;
    pending.current[id] = { ...pending.current[id], ...serverPatch };
    debounce(id, async () => {
      const body = pending.current[id];
      delete pending.current[id];
      try {
        const { lead } = await api.patch(`/api/leads/${encodeURIComponent(id)}`, body);
        setSaveError(null);
        // Só aplica a resposta se você não digitou mais nada nesse meio-tempo.
        if (!pending.current[id]) setCrm((prev) => ({ ...prev, [id]: { ...lead, place: prev[id]?.place } }));
      } catch (e) {
        setSaveError(e);
      }
    });
  };

  const removeLead = async (placeId) => {
    await api.del(`/api/leads/${encodeURIComponent(placeId)}`);
    setCrm((prev) => {
      const next = { ...prev };
      delete next[placeId];
      return next;
    });
  };

  const setSettings = (patch) => {
    setSettingsState((s) => ({ ...s, ...patch }));
    pendingSettings.current = { ...pendingSettings.current, ...patch };
    debounce('__settings__', async () => {
      const body = pendingSettings.current;
      pendingSettings.current = {};
      try {
        await api.put('/api/settings', body);
        setSaveError(null);
      } catch (e) {
        setSaveError(e);
      }
    });
  };

  /** Carrega nome/endereço dos leads do funil (Place Details Pro, com cache de 15 min no servidor). */
  const loadFunnelPlaces = useCallback(async () => {
    const r = await api.get('/api/leads?include=place');
    setCrm((prev) => toMap(r.leads, prev));
    return r;
  }, []);

  return { auth, login, logout, ready, loadError, reload: load, saveError, notice, setNotice, settings, setSettings, crm, updateLead, removeLead, loadFunnelPlaces };
}

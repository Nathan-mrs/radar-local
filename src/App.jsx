import { useEffect, useMemo, useState } from 'react';
import Globe from './components/Globe.jsx';
import LeadCard from './components/LeadCard.jsx';
import LeadDrawer from './components/LeadDrawer.jsx';
import Pipeline from './components/Pipeline.jsx';
import { siteStatus, isMobile, leadScore, cityFromAddress } from './lib/leads.js';
import { loadCrm, saveCrm, loadSettings, saveSettings } from './lib/storage.js';

const SUGGESTIONS = ['barbearia em Parnaíba', 'hamburgueria em Parnaíba', 'pizzaria em São Bernardo MA', 'clínica odontológica em Teresina', 'pet shop em Parnaíba'];

export default function App() {
  const [view, setView] = useState('buscar');
  const [status, setStatus] = useState({ mode: '…', googleCalls: 0 });
  const [query, setQuery] = useState('');
  const [lastQuery, setLastQuery] = useState('');
  const [places, setPlaces] = useState([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [crm, setCrm] = useState(loadCrm);
  const [settings, setSettings] = useState(loadSettings);
  const [showSettings, setShowSettings] = useState(false);
  const [sort, setSort] = useState('score');
  const [searchSeq, setSearchSeq] = useState(0);

  useEffect(() => {
    fetch('/api/status').then((r) => r.json()).then(setStatus).catch(() => setStatus({ mode: 'offline' }));
  }, []);
  useEffect(() => saveCrm(crm), [crm]);
  useEffect(() => saveSettings(settings), [settings]);

  const setS = (patch) => setSettings((s) => ({ ...s, ...patch }));

  const search = async (q = query) => {
    const text = q.trim();
    if (!text) return;
    setQuery(text);
    setSearching(true);
    setError('');
    setSelected(null);
    try {
      const r = await fetch('/api/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: text }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Falha na busca');
      setPlaces(d.places);
      setLastQuery(text);
      setSearchSeq((n) => n + 1);
      setStatus((s) => ({ ...s, googleCalls: d.googleCalls ?? s.googleCalls }));
    } catch (e) {
      setError(e.message);
    } finally {
      setSearching(false);
    }
  };

  const filtered = useMemo(() => {
    const list = places.filter((p) => {
      const s = siteStatus(p.website);
      if (settings.siteFilter === 'sem-site' && s !== 'none') return false;
      if (settings.siteFilter === 'sem-site-ou-social' && s === 'site') return false;
      if ((p.rating || 0) < Number(settings.minRating)) return false;
      if ((p.reviewsCount || 0) < Number(settings.minReviews)) return false;
      if (settings.onlyMobile && !isMobile(p)) return false;
      return true;
    });
    const by = {
      score: (a, b) => leadScore(b) - leadScore(a),
      rating: (a, b) => (b.rating || 0) - (a.rating || 0) || b.reviewsCount - a.reviewsCount,
      reviews: (a, b) => b.reviewsCount - a.reviewsCount,
    }[sort];
    return [...list].sort(by);
  }, [places, settings, sort]);

  const counts = useMemo(() => {
    const c = { none: 0, social: 0, site: 0 };
    places.forEach((p) => c[siteStatus(p.website)]++);
    return c;
  }, [places]);

  const updateCrm = (place, patch) => {
    setCrm((prev) => {
      const old = prev[place.id] || {};
      const snapshot = place.address
        ? {
            name: place.name, category: place.category, address: place.address, city: cityFromAddress(place.address),
            phone: place.phone, phoneIntl: place.phoneIntl, rating: place.rating, reviewsCount: place.reviewsCount,
            website: place.website, mapsUrl: place.mapsUrl, lat: place.lat, lng: place.lng, shortAddress: place.shortAddress,
          }
        : {};
      const next = { ...old, ...snapshot, ...patch, updatedAt: new Date().toISOString() };
      if (patch.status && patch.status !== old.status) next.history = [...(old.history || []), { status: patch.status, at: next.updatedAt }];
      if (!next.status) next.status = 'novo';
      return { ...prev, [place.id]: next };
    });
  };

  const openFromPipeline = (entry) => setSelected({ id: entry.id, ...entry });

  return (
    <div className="app">
      <header className="top">
        <div className="brand"><img src="/favicon.svg" alt="" /> Radar Local</div>
        <nav className="seg">
          <button className={view === 'buscar' ? 'on' : ''} onClick={() => setView('buscar')}>Buscar clientes</button>
          <button className={view === 'funil' ? 'on' : ''} onClick={() => setView('funil')}>Meu funil ({Object.keys(crm).length})</button>
        </nav>
        <div className="top-right">
          <span className={`mode mode-${status.mode}`} title="Requisições pagas feitas ao Google desde que o servidor ligou">
            {status.mode === 'live' ? `Google ativo · ${status.googleCalls} req.` : status.mode === 'demo' ? 'Modo demo (dados fictícios)' : status.mode === 'offline' ? 'Servidor desligado' : '…'}
          </span>
          <button className="icon" onClick={() => setShowSettings(true)} title="Ajustes">⚙</button>
        </div>
      </header>

      {view === 'buscar' && (
        <>
          <section className="hero">
            <Globe places={filtered} allPlaces={places} searchId={searchSeq} searching={searching} selectedId={selected?.id} onSelect={setSelected} />
            <div className="hero-overlay">
              {!places.length && !searching && (
                <div className="hero-text">
                  <h1>Ache negócios bem avaliados<br /><span>que ainda não têm site.</span></h1>
                </div>
              )}
              <form className="searchbar" onSubmit={(e) => { e.preventDefault(); search(); }}>
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder='Ex.: "barbearia em Parnaíba"' />
                <button className="primary" disabled={searching}>{searching ? 'Buscando…' : 'Buscar'}</button>
              </form>
              {!places.length && !searching && (
                <div className="suggest">{SUGGESTIONS.map((s) => <button key={s} onClick={() => search(s)}>{s}</button>)}</div>
              )}
              {error && <p className="err">{error}</p>}
            </div>
            <div className="legend"><i style={{ '--c': '#22c55e' }} />sem site <i style={{ '--c': '#facc15' }} />só rede social <i style={{ '--c': '#71717a' }} />tem site</div>
          </section>

          {places.length > 0 && (
            <section className="wrap results">
              <div className="filters">
                <div className="summary">
                  <b>{filtered.length}</b> leads de {places.length} resultados para “{lastQuery}”
                  <span className="muted small"> · {counts.none} sem site · {counts.social} só rede social · {counts.site} com site</span>
                </div>
                <div className="filter-row">
                  <select value={settings.siteFilter} onChange={(e) => setS({ siteFilter: e.target.value })}>
                    <option value="sem-site-ou-social">Sem site ou só rede social</option>
                    <option value="sem-site">Só sem site nenhum</option>
                    <option value="todos">Todos</option>
                  </select>
                  <label>Nota mín. <input type="number" step="0.1" min="0" max="5" value={settings.minRating} onChange={(e) => setS({ minRating: e.target.value })} /></label>
                  <label>Avaliações mín. <input type="number" min="0" value={settings.minReviews} onChange={(e) => setS({ minReviews: e.target.value })} /></label>
                  <label className="check"><input type="checkbox" checked={settings.onlyMobile} onChange={(e) => setS({ onlyMobile: e.target.checked })} /> Só celular</label>
                  <select value={sort} onChange={(e) => setSort(e.target.value)}>
                    <option value="score">Ordenar: melhor lead</option>
                    <option value="rating">Ordenar: nota</option>
                    <option value="reviews">Ordenar: nº de avaliações</option>
                  </select>
                </div>
              </div>
              {filtered.length === 0 ? (
                <p className="empty">Nenhum negócio passou nos filtros. Tente baixar a nota mínima ou o número de avaliações.</p>
              ) : (
                <div className="grid">
                  {filtered.map((p) => <LeadCard key={p.id} place={p} crmEntry={crm[p.id]} active={selected?.id === p.id} onOpen={setSelected} />)}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {view === 'funil' && <Pipeline crm={crm} settings={settings} onOpen={openFromPipeline} onUpdate={updateCrm} />}

      {selected && <LeadDrawer place={selected} crmEntry={crm[selected.id]} settings={settings} onClose={() => setSelected(null)} onUpdateCrm={updateCrm} />}

      {showSettings && (
        <div className="modal-bg" onClick={() => setShowSettings(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Ajustes</h3>
            <p className="muted small">Usados nas mensagens de WhatsApp e no cálculo da receita do funil.</p>
            <label className="field"><span>Seu nome</span><input value={settings.myName} onChange={(e) => setS({ myName: e.target.value })} placeholder="Nathan" /></label>
            <label className="field"><span>Nome do seu negócio (opcional)</span><input value={settings.myBusiness} onChange={(e) => setS({ myBusiness: e.target.value })} placeholder="NM Sites" /></label>
            <label className="field"><span>Mensalidade do site (R$)</span><input type="number" value={settings.price} onChange={(e) => setS({ price: e.target.value })} /></label>
            <div className="row end"><button className="primary" onClick={() => setShowSettings(false)}>Pronto</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

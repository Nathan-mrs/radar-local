import { useCallback, useEffect, useMemo, useState } from 'react';
import Globe from './components/Globe.jsx';
import LeadCard from './components/LeadCard.jsx';
import LeadDrawer from './components/LeadDrawer.jsx';
import Pipeline from './components/Pipeline.jsx';
import UsageBadge from './components/UsageBadge.jsx';
import GoogleSetup from './components/GoogleSetup.jsx';
import SweepConfirm from './components/SweepConfirm.jsx';
import ErrorBox from './components/ErrorBox.jsx';
import Login from './components/Login.jsx';
import { siteStatus, isMobile, leadScore } from './lib/leads.js';
import { api } from './lib/api.js';
import { useAppData } from './lib/useAppData.js';

const SUGGESTIONS = ['barbearia em Parnaíba', 'hamburgueria em Parnaíba', 'pizzaria em São Bernardo MA', 'clínica odontológica em Teresina', 'pet shop em Parnaíba'];

export default function App() {
  const [view, setView] = useState('buscar');
  const [status, setStatus] = useState({ mode: '…' });
  const [query, setQuery] = useState('');
  const [lastQuery, setLastQuery] = useState('');
  const [places, setPlaces] = useState([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState(null);
  const data = useAppData();
  const { settings, crm } = data;
  const [settingsTab, setSettingsTab] = useState(null); // null = fechado | 'perfil' | 'google'
  const [sort, setSort] = useState('score');
  const [searchSeq, setSearchSeq] = useState(0);
  const [pages, setPages] = useState(1);
  const [sweepMode, setSweepMode] = useState(false);
  const [sweepPlan, setSweepPlan] = useState(null);
  const [sweepOpts, setSweepOpts] = useState({ cellKm: 2.5, pagesPerCell: 1 });

  const refreshStatus = useCallback(() => {
    api
      .get('/api/status')
      .then((s) => {
        setStatus(s);
        setPages((p) => Math.min(p, s.maxPages || 1));
      })
      .catch(() => setStatus({ mode: 'offline' }));
  }, []);
  useEffect(refreshStatus, [refreshStatus]);
  const setS = data.setSettings;
  const onUsage = (usage) => usage && setStatus((s) => ({ ...s, usage }));

  const showResults = (d, text, extraNotice = '') => {
    setPlaces(d.places);
    setLastQuery(text);
    setSearchSeq((n) => n + 1);
    onUsage(d.usage);
    const parts = [];
    if (d.fromCache) parts.push('Resultado do cache (não gastou requisição).');
    else if (status.mode === 'live' && d.requests != null) parts.push(`${d.requests} requisição(ões) ao Google.`);
    if (extraNotice) parts.push(extraNotice);
    if (d.warning) parts.push(`⚠ ${d.warning}`);
    setNotice(parts.join(' '));
  };

  const search = async (q = query) => {
    const text = q.trim();
    if (!text) return;
    setQuery(text);
    setError(null);
    setNotice('');
    setSelected(null);
    if (sweepMode) return estimateSweep(text, sweepOpts);
    setSearching(true);
    try {
      showResults(await api.post('/api/search', { query: text, pages }), text);
    } catch (e) {
      setError(e);
    } finally {
      setSearching(false);
    }
  };

  // Varredura: primeiro a estimativa (só geocodifica), depois a confirmação.
  const estimateSweep = async (text, opts) => {
    setSearching(true);
    try {
      const plan = await api.post('/api/sweep/estimate', { query: text, ...opts });
      onUsage(plan.usage);
      setSweepPlan({ ...plan, query: text });
    } catch (e) {
      setError(e);
    } finally {
      setSearching(false);
    }
  };
  const changeSweepOpts = (patch) => {
    const next = { ...sweepOpts, ...patch };
    setSweepOpts(next);
    estimateSweep(sweepPlan.query, next);
  };
  const runSweep = async () => {
    setSearching(true);
    try {
      const d = await api.post('/api/sweep', { query: sweepPlan.query, confirm: true, ...sweepOpts });
      setSweepPlan(null);
      showResults(d, sweepPlan.query, `Varredura: ${d.cellsDone}/${d.cells} células.`);
    } catch (e) {
      setSweepPlan(null);
      setError(e);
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

  const updateCrm = data.updateLead;

  // Do funil: abre o painel com o que já se sabe (nome/endereço); os detalhes completos carregam no painel.
  const openFromPipeline = (lead) => setSelected({ id: lead.placeId, name: lead.place?.name || 'Carregando…', ...(lead.place || {}) });
  const maxPages = status.maxPages || 1;

  if (!data.auth.checked) return <div className="boot muted">Carregando…</div>;
  if (data.auth.required && !data.auth.authenticated) return <Login onLogin={data.login} />;

  return (
    <div className="app">
      <header className="top">
        <div className="brand"><img src="/favicon.svg" alt="" /> Radar Local</div>
        <nav className="seg">
          <button className={view === 'buscar' ? 'on' : ''} onClick={() => setView('buscar')}>Buscar clientes</button>
          <button className={view === 'funil' ? 'on' : ''} onClick={() => setView('funil')}>Meu funil ({Object.keys(crm).length})</button>
        </nav>
        <div className="top-right">
          <UsageBadge status={status} onClick={() => setSettingsTab('google')} />
          <button className="icon" onClick={() => setSettingsTab('perfil')} title="Ajustes">⚙</button>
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
                {!sweepMode && maxPages > 1 && (
                  <select value={pages} onChange={(e) => setPages(Number(e.target.value))} title="Cada página = 1 requisição ao Google">
                    {[1, 2, 3].filter((n) => n <= maxPages).map((n) => <option key={n} value={n}>{n * 20}</option>)}
                  </select>
                )}
                <button className="primary" disabled={searching}>{searching ? 'Buscando…' : sweepMode ? 'Estimar' : 'Buscar'}</button>
              </form>
              <label className="sweep-toggle" title="Divide a cidade em células e busca em cada uma. Acha muito mais negócios, mas gasta mais requisições.">
                <input type="checkbox" checked={sweepMode} onChange={(e) => setSweepMode(e.target.checked)} /> Varredura da cidade inteira (grade)
              </label>
              {!places.length && !searching && (
                <div className="suggest">{SUGGESTIONS.map((s) => <button key={s} onClick={() => search(s)}>{s}</button>)}</div>
              )}
              <ErrorBox error={error} onRetry={() => search()} />
            </div>
            <div className="legend"><i style={{ '--c': '#22c55e' }} />sem site <i style={{ '--c': '#facc15' }} />só rede social <i style={{ '--c': '#71717a' }} />tem site</div>
          </section>

          {places.length > 0 && (
            <section className="wrap results">
              <div className="filters">
                <div className="summary">
                  <b>{filtered.length}</b> leads de {places.length} resultados para “{lastQuery}”
                  <span className="muted small"> · {counts.none} sem site · {counts.social} só rede social · {counts.site} com site</span>
                  {notice && <div className="muted small">{notice}</div>}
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

      {(data.loadError || data.saveError || data.notice) && (
        <div className="wrap banner-stack">
          {data.loadError && <ErrorBox error={{ ...data.loadError, message: `Não consegui carregar seu funil: ${data.loadError.message}` }} onRetry={data.reload} />}
          {data.saveError && <ErrorBox error={{ ...data.saveError, message: `Não consegui salvar: ${data.saveError.message}` }} />}
          {data.notice && (
            <div className="okbox">
              <b>{data.notice}</b>
              <div className="row"><button onClick={() => data.setNotice('')}>Ok</button></div>
            </div>
          )}
        </div>
      )}

      {view === 'funil' && <Pipeline crm={crm} settings={settings} ready={data.ready} loadPlaces={data.loadFunnelPlaces} onUsage={onUsage} onOpen={openFromPipeline} onUpdate={updateCrm} onRemove={data.removeLead} />}

      {selected && <LeadDrawer place={selected} crmEntry={crm[selected.id]} settings={settings} onClose={() => setSelected(null)} onUpdateCrm={updateCrm} onUsage={onUsage} />}

      {sweepPlan && (
        <SweepConfirm plan={sweepPlan} opts={sweepOpts} mode={status.mode} busy={searching} onChange={changeSweepOpts} onConfirm={runSweep} onCancel={() => setSweepPlan(null)} />
      )}

      {settingsTab && (
        <div className="modal-bg" onClick={() => setSettingsTab(null)}>
          <div className="modal modal-wide" onClick={(e) => e.stopPropagation()}>
            <h3>Ajustes</h3>
            <nav className="tabs tabs-flush">
              <button className={settingsTab === 'perfil' ? 'on' : ''} onClick={() => setSettingsTab('perfil')}>Seu perfil</button>
              <button className={settingsTab === 'google' ? 'on' : ''} onClick={() => setSettingsTab('google')}>Configurar Google</button>
            </nav>
            {settingsTab === 'perfil' && (
              <>
                <p className="muted small">Usados nas mensagens de WhatsApp e no cálculo da receita do funil.</p>
                <label className="field"><span>Seu nome</span><input value={settings.myName} onChange={(e) => setS({ myName: e.target.value })} placeholder="Nathan" /></label>
                <label className="field"><span>Nome do seu negócio (opcional)</span><input value={settings.myBusiness} onChange={(e) => setS({ myBusiness: e.target.value })} placeholder="NM Sites" /></label>
                <label className="field"><span>Mensalidade do site (R$)</span><input type="number" value={settings.price} onChange={(e) => setS({ price: e.target.value })} /></label>
              </>
            )}
            {settingsTab === 'google' && <GoogleSetup status={status} onRefresh={refreshStatus} />}
            <div className="row end">
              {data.auth.required && <button onClick={data.logout}>Sair</button>}<button className="primary" onClick={() => setSettingsTab(null)}>Pronto</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

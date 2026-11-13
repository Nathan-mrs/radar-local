import { useEffect, useMemo, useState } from 'react';
import { SITE_LABEL, siteStatus, isMobile, whatsappNumber, leadScore, cityFromAddress } from '../lib/leads.js';
import { MESSAGE_TEMPLATES, fillTemplate, buildSitePrompt } from '../lib/templates.js';
import { buildPreviewHtml, slugify } from '../lib/preview.js';
import { STAGES } from '../lib/storage.js';

import { api } from '../lib/api.js';
import ErrorBox from './ErrorBox.jsx';

function copy(text, setFlash) {
  navigator.clipboard?.writeText(text).then(
    () => setFlash('Copiado!'),
    () => setFlash('Não deu pra copiar — selecione e copie manualmente')
  );
  setTimeout(() => setFlash(''), 1800);
}

export default function LeadDrawer({ place: basePlace, crmEntry, settings, onClose, onUpdateCrm, onUsage }) {
  const [tab, setTab] = useState('info');
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [tplId, setTplId] = useState(siteStatus(basePlace.website) === 'social' ? 'social' : 'previa');
  const [msg, setMsg] = useState('');
  const [flash, setFlash] = useState('');

  const place = useMemo(() => ({ ...basePlace, ...(details || {}) }), [basePlace, details]);
  const entry = crmEntry || {};

  // Busca avaliações e horários só ao abrir (economiza requisições).
  // O servidor guarda em cache por 15 min, então reabrir o mesmo lead não paga de novo.
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let alive = true;
    setTab('info');
    setError(null);
    setDetails(null);
    setLoading(true);
    api
      .get(`/api/place/${encodeURIComponent(basePlace.id)}`)
      .then((d) => {
        if (!alive) return;
        onUsage?.(d.usage);
        if (d.place) setDetails(d.place);
      })
      .catch((e) => alive && setError(e))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basePlace.id, reload]);

  useEffect(() => {
    const tpl = MESSAGE_TEMPLATES.find((t) => t.id === tplId);
    setMsg(fillTemplate(tpl.text, place, settings, entry.previewUrl));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tplId, place, settings, entry.previewUrl]);

  const prompt = useMemo(() => buildSitePrompt(place, settings), [place, settings]);
  const previewHtml = useMemo(() => buildPreviewHtml(place), [place]);
  const wa = whatsappNumber(place);
  const s = siteStatus(place.website);

  const update = (patch) => onUpdateCrm(place, patch);

  const sendWhatsapp = () => {
    if (!wa) return;
    window.open(`https://wa.me/${wa}?text=${encodeURIComponent(msg)}`, '_blank');
    if (!entry.status || entry.status === 'novo') update({ status: 'abordado' });
  };

  const openPreview = () => {
    const url = URL.createObjectURL(new Blob([previewHtml], { type: 'text/html' }));
    window.open(url, '_blank');
  };
  const downloadPreview = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([previewHtml], { type: 'text/html' }));
    a.download = `previa-${slugify(place.name)}.html`;
    a.click();
  };

  return (
    <aside className="drawer">
      <div className="drawer-head">
        <div>
          <span className={`tag tag-${s}`}>{SITE_LABEL[s]}</span>
          <h2>{place.name}</h2>
          <p className="muted small">{place.category} · {cityFromAddress(place.address)}</p>
        </div>
        <button className="icon" onClick={onClose} aria-label="Fechar">✕</button>
      </div>

      <div className="stage-row">
        {STAGES.map((st) => (
          <button key={st.id} className={`chip ${(entry.status || '') === st.id ? 'chip-on' : ''}`} style={{ '--c': st.color }} onClick={() => update({ status: st.id })}>
            {st.label}
          </button>
        ))}
      </div>

      <nav className="tabs">
        {[['info', 'Informações'], ['whats', 'WhatsApp'], ['prompt', 'Prompt do site'], ['preview', 'Prévia']].map(([id, label]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>
        ))}
      </nav>

      <div className="drawer-body">
        {loading && <p className="muted small">Carregando avaliações e horários…</p>}
        {error && <ErrorBox error={{ ...error, message: `Detalhes indisponíveis: ${error.message}` }} onRetry={() => setReload((n) => n + 1)} />}

        {tab === 'info' && (
          <div className="stack">
            <div className="kpis">
              <div><b>★ {place.rating ?? '—'}</b><span>nota</span></div>
              <div><b>{place.reviewsCount}</b><span>avaliações</span></div>
              <div><b>{leadScore(place)}</b><span>pontuação</span></div>
            </div>
            <dl className="dl">
              <dt>Telefone</dt><dd>{place.phone || '—'} {place.phone && <em className={isMobile(place) ? 'ok' : 'muted'}>{isMobile(place) ? '(celular, WhatsApp provável)' : '(fixo, talvez sem WhatsApp)'}</em>}</dd>
              <dt>Endereço</dt><dd>{place.address}</dd>
              <dt>Link atual</dt><dd>{place.website ? <a href={place.website} target="_blank" rel="noreferrer">{place.website}</a> : 'nenhum'}</dd>
              {place.mapsUrl && (<><dt>Google Maps</dt><dd><a href={place.mapsUrl} target="_blank" rel="noreferrer">abrir ficha no Google</a></dd></>)}
            </dl>
            {place.hours?.length > 0 && (
              <div><h4>Horários</h4><ul className="hours">{place.hours.map((h) => <li key={h}>{h}</li>)}</ul></div>
            )}
            {place.reviews?.length > 0 && (
              <div>
                <h4>Avaliações (use na abordagem)</h4>
                {place.reviews.slice(0, 5).map((r, i) => (
                  <blockquote key={i}><b>{r.author}</b> · {'★'.repeat(r.rating || 0)} <span className="muted">{r.when}</span><br />{r.text}</blockquote>
                ))}
              </div>
            )}
            <label className="field">
              <span>Anotações</span>
              <textarea rows={3} value={entry.notes || ''} placeholder="Ex.: falei com o dono, pediu pra voltar segunda…" onChange={(e) => update({ notes: e.target.value })} />
            </label>
          </div>
        )}

        {tab === 'whats' && (
          <div className="stack">
            <div className="chips">
              {MESSAGE_TEMPLATES.map((t) => (
                <button key={t.id} className={`chip ${tplId === t.id ? 'chip-on' : ''}`} onClick={() => setTplId(t.id)}>{t.label}</button>
              ))}
            </div>
            <label className="field">
              <span>Link da prévia publicada (opcional)</span>
              <input value={entry.previewUrl || ''} placeholder="https://previa-barbearia.netlify.app" onChange={(e) => update({ previewUrl: e.target.value })} />
            </label>
            <textarea className="msg" rows={11} value={msg} onChange={(e) => setMsg(e.target.value)} />
            {!settings.myName && <p className="warn small">Dica: coloque seu nome em ⚙ Ajustes pra mensagem sair completa.</p>}
            <div className="row">
              <button className="primary" disabled={!wa} onClick={sendWhatsapp}>Abrir no WhatsApp</button>
              <button onClick={() => copy(msg, setFlash)}>Copiar</button>
            </div>
            {!isMobile(place) && wa && <p className="warn small">Esse número parece fixo. Pode não ter WhatsApp, então talvez valha ligar.</p>}
            <p className="muted small">Você revisa e envia a mensagem no seu WhatsApp, uma por vez. Nada de disparo em massa: isso é o que derruba número.</p>
          </div>
        )}

        {tab === 'prompt' && (
          <div className="stack">
            <p className="muted small">Cole no Lovable, Bolt, v0 ou Claude pra gerar o site completo. {place.reviews?.length ? 'Já inclui as avaliações reais.' : ''}</p>
            <textarea className="msg mono" rows={18} readOnly value={prompt} />
            <div className="row">
              <button className="primary" onClick={() => copy(prompt, setFlash)}>Copiar prompt</button>
              <a className="btn" href="https://lovable.dev" target="_blank" rel="noreferrer">Lovable</a>
              <a className="btn" href="https://bolt.new" target="_blank" rel="noreferrer">Bolt</a>
              <a className="btn" href="https://v0.dev" target="_blank" rel="noreferrer">v0</a>
            </div>
          </div>
        )}

        {tab === 'preview' && (
          <div className="stack">
            <p className="muted small">Uma prévia instantânea feita com os dados do Google. Baixe, publique de graça (arraste no app.netlify.com/drop) e cole o link na aba WhatsApp.</p>
            <iframe className="preview" title="Prévia" srcDoc={previewHtml} />
            <div className="row">
              <button className="primary" onClick={openPreview}>Abrir em nova aba</button>
              <button onClick={downloadPreview}>Baixar HTML</button>
              <a className="btn" href="https://app.netlify.com/drop" target="_blank" rel="noreferrer">Publicar (Netlify Drop)</a>
            </div>
          </div>
        )}
      </div>
      {flash && <div className="toast">{flash}</div>}
    </aside>
  );
}

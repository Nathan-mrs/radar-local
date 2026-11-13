import { SITE_LABEL, siteStatus, socialPlatform, isMobile, leadScore } from '../lib/leads.js';
import { STAGES } from '../lib/storage.js';

export default function LeadCard({ place, crmEntry, active, onOpen }) {
  const s = siteStatus(place.website);
  const score = leadScore(place);
  const stage = STAGES.find((x) => x.id === crmEntry?.status);
  return (
    <div role="button" tabIndex={0} className={`lead ${active ? 'lead-active' : ''}`} onClick={() => onOpen(place)} onKeyDown={(e) => e.key === 'Enter' && onOpen(place)}>
      <div className="lead-top">
        <span className={`tag tag-${s}`} title={socialPlatform(place.website) || undefined}>{s === 'social' ? `Só ${socialPlatform(place.website)}` : SITE_LABEL[s]}</span>
        <span className="score" title="Pontuação do lead (nota, avaliações, site, celular)">{score}</span>
      </div>
      <h3>{place.name}</h3>
      <p className="muted small">{place.category}</p>
      <div className="lead-meta">
        <span>★ {place.rating ?? '—'} <span className="muted">({place.reviewsCount})</span></span>
        {place.phone ? <span className={isMobile(place) ? 'ok' : 'muted'}>{isMobile(place) ? '● WhatsApp provável' : '☎ fixo'}</span> : <span className="muted">sem telefone</span>}
      </div>
      <p className="muted small ellipsis">{place.shortAddress}</p>
      {stage && <span className="stage" style={{ '--c': stage.color }}>{stage.label}</span>}
    </div>
  );
}

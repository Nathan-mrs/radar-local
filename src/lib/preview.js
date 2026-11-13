import { cityFromAddress, whatsappNumber } from './leads.js';

// Gera uma prévia de site (HTML único, sem dependências) com os dados do negócio.
// Você pode abrir, baixar e publicar de graça (ex.: Netlify Drop) pra mandar o link pro dono.

const THEMES = [
  { match: /barb/i, bg: '#0f0f0f', surface: '#1a1a1a', text: '#f5f5f4', muted: '#a8a29e', accent: '#c9a227', accentText: '#0f0f0f', emoji: '💈' },
  { match: /hamb|lanch|burg/i, bg: '#1c1917', surface: '#292524', text: '#fafaf9', muted: '#d6d3d1', accent: '#f59e0b', accentText: '#1c1917', emoji: '🍔' },
  { match: /pizz/i, bg: '#fffbf5', surface: '#ffffff', text: '#3f1d0b', muted: '#7c5a45', accent: '#c2410c', accentText: '#ffffff', emoji: '🍕' },
  { match: /odont|dent|clín|clin|médic|medic|saúde|saude/i, bg: '#f0fdfa', surface: '#ffffff', text: '#083344', muted: '#475569', accent: '#0e7490', accentText: '#ffffff', emoji: '🦷' },
  { match: /pet|vet/i, bg: '#f7fee7', surface: '#ffffff', text: '#14532d', muted: '#4d7c0f', accent: '#16a34a', accentText: '#ffffff', emoji: '🐾' },
  { match: /salão|salao|beleza|estética|estetica|unha|cabel/i, bg: '#fdf6f3', surface: '#ffffff', text: '#4a2c2a', muted: '#8a6a66', accent: '#c0848c', accentText: '#ffffff', emoji: '💅' },
];
const DEFAULT_THEME = { bg: '#0b1020', surface: '#121a33', text: '#eef2ff', muted: '#a5b4fc', accent: '#8b5cf6', accentText: '#ffffff', emoji: '⭐' };

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function buildPreviewHtml(place) {
  const t = THEMES.find((x) => x.match.test(place.category || '')) || DEFAULT_THEME;
  const city = cityFromAddress(place.address);
  const wa = whatsappNumber(place);
  const waLink = wa ? `https://wa.me/${wa}?text=${encodeURIComponent(`Olá! Vim pelo site da ${place.name}.`)}` : '#';
  const rating = place.rating ? String(place.rating).replace('.', ',') : '5,0';
  const reviews = (place.reviews || []).filter((r) => r.text).slice(0, 3);
  const hours = place.hours || [];
  const cat = place.category || 'Negócio local';

  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(place.name)} | ${esc(cat)} em ${esc(city)}</title>
<meta name="description" content="${esc(place.name)}: ${esc(cat.toLowerCase())} em ${esc(city)} com nota ${rating} no Google. Fale no WhatsApp.">
<style>
*{box-sizing:border-box;margin:0;padding:0}body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:${t.bg};color:${t.text};line-height:1.6}
a{color:inherit}.wrap{max-width:1040px;margin:0 auto;padding:0 20px}
header{padding:18px 0}header .wrap{display:flex;justify-content:space-between;align-items:center}.logo{font-weight:800;font-size:20px;letter-spacing:-.02em}
.btn{display:inline-flex;align-items:center;gap:8px;background:${t.accent};color:${t.accentText};padding:14px 22px;border-radius:999px;font-weight:700;text-decoration:none;transition:transform .15s}.btn:hover{transform:translateY(-2px)}
.btn.ghost{background:transparent;border:1.5px solid ${t.accent};color:${t.text}}
.hero{padding:64px 0 72px;text-align:center}.badge{display:inline-block;padding:6px 14px;border-radius:999px;background:${t.surface};color:${t.muted};font-size:14px;margin-bottom:20px}
.hero .emoji{font-size:56px}.hero h1{font-size:clamp(36px,7vw,64px);line-height:1.05;letter-spacing:-.03em;margin:10px 0 16px}
.hero p{color:${t.muted};font-size:19px;max-width:620px;margin:0 auto 28px}.cta{display:flex;gap:12px;justify-content:center;flex-wrap:wrap}
section{padding:56px 0}h2{font-size:30px;letter-spacing:-.02em;margin-bottom:24px;text-align:center}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px}
.card{background:${t.surface};border-radius:18px;padding:22px;border:1px solid ${t.accent}22}.card .stars{color:${t.accent};letter-spacing:2px}
.card p{color:${t.muted};margin:8px 0}.card b{font-size:15px}
.info{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px}.info li{list-style:none;padding:4px 0;color:${t.muted};text-transform:capitalize}
footer{padding:36px 0;text-align:center;color:${t.muted};font-size:14px}
.float{position:fixed;right:18px;bottom:18px;width:60px;height:60px;border-radius:50%;background:#25d366;display:grid;place-items:center;box-shadow:0 10px 30px #0005;text-decoration:none;font-size:28px}
.ribbon{background:${t.accent};color:${t.accentText};text-align:center;font-size:13px;padding:6px}
</style></head><body>
<div class="ribbon">Prévia criada para ${esc(place.name)} — personalizamos com suas fotos e serviços</div>
<header><div class="wrap"><div class="logo">${esc(place.name)}</div><a class="btn" href="${waLink}" target="_blank">WhatsApp</a></div></header>
<div class="hero"><div class="wrap">
<div class="emoji">${t.emoji}</div>
<span class="badge">★ ${rating} no Google · ${place.reviewsCount || 0} avaliações</span>
<h1>${esc(cat)} em ${esc(city || 'sua cidade')}<br>que os clientes recomendam</h1>
<p>Qualidade, atendimento caprichado e preço justo. Venha conhecer a ${esc(place.name)}.</p>
<div class="cta"><a class="btn" href="${waLink}" target="_blank">💬 Chamar no WhatsApp</a>${place.mapsUrl ? `<a class="btn ghost" href="${esc(place.mapsUrl)}" target="_blank">📍 Como chegar</a>` : ''}</div>
</div></div>
${reviews.length ? `<section><div class="wrap"><h2>O que dizem nossos clientes</h2><div class="grid">${reviews
    .map((r) => `<div class="card"><div class="stars">${'★'.repeat(Math.round(r.rating || 5))}</div><p>“${esc(r.text.slice(0, 220))}${r.text.length > 220 ? '…' : ''}”</p><b>${esc((r.author || '').split(' ')[0])}</b></div>`)
    .join('')}</div></div></section>` : ''}
<section><div class="wrap info">
<div class="card"><h3>📍 Onde estamos</h3><p>${esc(place.address || '')}</p>${place.mapsUrl ? `<a class="btn ghost" style="margin-top:10px" href="${esc(place.mapsUrl)}" target="_blank">Abrir no mapa</a>` : ''}</div>
<div class="card"><h3>🕒 Horários</h3>${hours.length ? `<ul>${hours.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : `<p>Consulte pelo WhatsApp ${esc(place.phone || '')}</p>`}</div>
</div></section>
<footer>${esc(place.name)} · ${esc(place.phone || '')}<br>© ${new Date().getFullYear()}</footer>
<a class="float" href="${waLink}" target="_blank" aria-label="WhatsApp">💬</a>
</body></html>`;
}

export function slugify(s = '') {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

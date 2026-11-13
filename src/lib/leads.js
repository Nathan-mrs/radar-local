// Regras de classificação e pontuação dos leads.

const SOCIAL_DOMAINS = [
  'instagram.com', 'facebook.com', 'fb.com', 'linktr.ee', 'linktree', 'wa.me', 'whatsapp.com',
  'tiktok.com', 'linkin.bio', 'beacons.ai', 'bio.link', 'ifood.com.br', 'goo.gl', 'google.com/maps',
  'maps.app.goo.gl', 'youtube.com', 'twitter.com', 'x.com', 'anota.ai', 'cardapioweb', 'goomer',
];

/** 'none' = sem site | 'social' = só rede social/link | 'site' = tem site próprio */
export function siteStatus(website) {
  if (!website) return 'none';
  const w = website.toLowerCase();
  return SOCIAL_DOMAINS.some((d) => w.includes(d)) ? 'social' : 'site';
}

export const SITE_LABEL = { none: 'Sem site', social: 'Só rede social', site: 'Tem site' };

export function onlyDigits(s = '') {
  return String(s).replace(/\D/g, '');
}

/** Número no formato do wa.me (55 + DDD + número). */
export function whatsappNumber(place) {
  let d = onlyDigits(place.phoneIntl || place.phone || '');
  if (!d) return null;
  if (!d.startsWith('55')) d = '55' + d;
  return d;
}

/** Celular brasileiro = 9 dígitos começando com 9 depois do DDD → WhatsApp provável. */
export function isMobile(place) {
  const d = whatsappNumber(place);
  if (!d) return false;
  const local = d.slice(4);
  return local.length === 9 && local.startsWith('9');
}

/** Pontuação 0–100: quanto maior, melhor o lead para vender site. */
export function leadScore(place) {
  const s = siteStatus(place.website);
  let score = 0;
  score += s === 'none' ? 35 : s === 'social' ? 25 : 0;
  score += place.rating ? Math.max(0, (place.rating - 3.5) / 1.5) * 25 : 0;
  score += Math.min(25, Math.log10((place.reviewsCount || 0) + 1) * 10);
  score += isMobile(place) ? 15 : place.phone ? 5 : 0;
  return Math.round(Math.min(100, score));
}

export function cityFromAddress(address = '') {
  // "Rua X, 123 - Centro, Parnaíba - PI, 64200-000, Brasil" → "Parnaíba"
  const parts = address.split(',').map((p) => p.trim());
  const withUf = parts.find((p) => / - [A-Z]{2}$/.test(p));
  if (withUf) return withUf.replace(/ - [A-Z]{2}$/, '').split(' - ').pop();
  return parts.length > 2 ? parts[parts.length - 3] : '';
}

export function firstName(name = '') {
  return name.split(' ')[0];
}

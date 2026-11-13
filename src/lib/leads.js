// Regras de classificação e pontuação dos leads.

/**
 * Domínios que NÃO são um site próprio: redes sociais, "link na bio", cardápios/delivery,
 * links do WhatsApp e páginas grátis do Google. Casamos pelo HOSTNAME (e subdomínios),
 * nunca por "contém", para evitar falsos positivos (ex.: "fox.com.br" não é "x.com").
 */
const SOCIAL_HOSTS = {
  // Redes sociais
  'instagram.com': 'Instagram',
  'instagr.am': 'Instagram',
  'facebook.com': 'Facebook',
  'fb.com': 'Facebook',
  'fb.me': 'Facebook',
  'tiktok.com': 'TikTok',
  'youtube.com': 'YouTube',
  'youtu.be': 'YouTube',
  'twitter.com': 'X (Twitter)',
  'x.com': 'X (Twitter)',
  'threads.net': 'Threads',
  'threads.com': 'Threads',
  'kwai.com': 'Kwai',
  'pinterest.com': 'Pinterest',
  'linkedin.com': 'LinkedIn',
  // WhatsApp
  'wa.me': 'WhatsApp',
  'whatsapp.com': 'WhatsApp',
  'wa.link': 'WhatsApp',
  // Link na bio
  'linktr.ee': 'Linktree',
  'linktree.com': 'Linktree',
  'linkin.bio': 'Link na bio',
  'beacons.ai': 'Beacons',
  'bio.link': 'Link na bio',
  'bio.site': 'Link na bio',
  'lnk.bio': 'Link na bio',
  'taplink.cc': 'Taplink',
  'taplink.ws': 'Taplink',
  'campsite.bio': 'Link na bio',
  'linkme.bio': 'Link na bio',
  'msha.ke': 'Link na bio',
  // Cardápio / delivery
  'ifood.com.br': 'iFood',
  'anota.ai': 'Anota AI',
  'anotaai.com': 'Anota AI',
  'goomer.app': 'Goomer',
  'goomer.com.br': 'Goomer',
  'cardapioweb.com': 'Cardápio Web',
  'cardapio.ai': 'Cardápio digital',
  'menudino.com': 'MenuDino',
  'aiqfome.com': 'aiqfome',
  'deliverymuch.com.br': 'Delivery Much',
  'rappi.com.br': 'Rappi',
  'neemo.com.br': 'Neemo',
  'olaclick.com': 'OlaClick',
  // Agendamento
  'booksy.com': 'Booksy',
  'trinks.com': 'Trinks',
  // Google (perfil e sites grátis — o business.site foi descontinuado em 2024 e os links morreram)
  'business.site': 'Site grátis do Google',
  'sites.google.com': 'Google Sites',
  'g.page': 'Perfil do Google',
  'maps.app.goo.gl': 'Google Maps',
  'goo.gl': 'Link encurtado',
  // Encurtadores (escondem o destino; quase sempre levam a WhatsApp/Instagram)
  'bit.ly': 'Link encurtado',
  'encurtador.com.br': 'Link encurtado',
  'cutt.ly': 'Link encurtado',
  'tinyurl.com': 'Link encurtado',
};

/** Lê hostname e caminho de uma URL "solta" (com ou sem https://), sem www./m. Retorna null se inválida. */
export function hostOf(url) {
  if (!url) return null;
  let s = String(url).trim();
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    return { host: u.hostname.toLowerCase().replace(/^(www|m|web|business)\.(?=.+\..+)/, ''), path: u.pathname.toLowerCase() };
  } catch {
    return null;
  }
}

/** Nome da plataforma quando o link NÃO é site próprio (ex.: "Instagram"); senão null. */
export function socialPlatform(website) {
  const h = hostOf(website);
  if (!h) return null;
  const { host, path } = h;
  // google.com/maps é perfil do Google; google.com sozinho não é rede social
  if (/^google\.com(\.br)?$/.test(host) && path.startsWith('/maps')) return 'Google Maps';
  for (const [domain, name] of Object.entries(SOCIAL_HOSTS)) {
    if (host === domain || host.endsWith(`.${domain}`)) return name;
  }
  return null;
}

/** 'none' = sem site | 'social' = só rede social/link | 'site' = tem site próprio */
export function siteStatus(website) {
  if (!website || !String(website).trim()) return 'none';
  return socialPlatform(website) ? 'social' : 'site';
}

export const SITE_LABEL = { none: 'Sem site', social: 'Só rede social', site: 'Tem site' };

export function onlyDigits(s = '') {
  return String(s ?? '').replace(/\D/g, '');
}

/** DDDs válidos no Brasil (Anatel). */
const DDDS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49,
  51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 73, 74, 75, 77, 79, 81, 82, 83, 84, 85, 86, 87, 88, 89, 91, 92,
  93, 94, 95, 96, 97, 98, 99,
]);

/**
 * Interpreta um telefone brasileiro em qualquer formato comum:
 * "+55 86 99999-1234", "(86) 9 9999-1234", "086 99999-1234", "0 15 86 99999-1234" (com operadora),
 * "5586999991234", "86 3322-1234"…
 * Retorna { ddd, local, e164, mobile } ou null (estrangeiro, 0800/4004, inválido).
 */
export function parseBrPhone(raw) {
  if (!raw) return null;
  const str = String(raw).trim();
  let d = onlyDigits(str);
  if (!d) return null;
  if (str.startsWith('+') && !d.startsWith('55')) return null; // número estrangeiro
  if (/^0?[3589]00/.test(d) || /^[34]00[0-9]\d{4}$/.test(d)) return null; // 0800, 0300, 4004-xxxx…

  if (d.startsWith('00')) d = d.slice(2); // 00 55 …
  if (d.startsWith('55') && (d.length === 12 || d.length === 13)) d = d.slice(2); // 55 + DDD + número
  else if (d.startsWith('0') && (d.length === 13 || d.length === 14)) d = d.slice(3); // 0 + operadora + DDD + número
  else if (d.startsWith('0') && (d.length === 11 || d.length === 12)) d = d.slice(1); // 0 + DDD + número

  if (d.length !== 10 && d.length !== 11) return null;
  const ddd = Number(d.slice(0, 2));
  if (!DDDS.has(ddd)) return null;
  let local = d.slice(2);

  // Celular no formato antigo (8 dígitos começando com 6–9): ganha o 9º dígito.
  if (local.length === 8 && /^[6-9]/.test(local)) local = `9${local}`;
  if (local.length === 9 && !local.startsWith('9')) return null;
  if (local.length === 8 && !/^[2-5]/.test(local)) return null;

  return { ddd: String(ddd), local, e164: `55${ddd}${local}`, mobile: local.length === 9 };
}

/** Número no formato do wa.me (55 + DDD + número) ou null. */
export function whatsappNumber(place) {
  return parseBrPhone(place?.phoneIntl)?.e164 || parseBrPhone(place?.phone)?.e164 || null;
}

/** Celular brasileiro (9 dígitos começando com 9 depois do DDD) → WhatsApp provável. */
export function isMobile(place) {
  const p = parseBrPhone(place?.phoneIntl) || parseBrPhone(place?.phone);
  return Boolean(p?.mobile);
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

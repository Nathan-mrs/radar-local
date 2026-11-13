import { describe, it, expect } from 'vitest';
import { siteStatus, socialPlatform, parseBrPhone, isMobile, whatsappNumber, leadScore, cityFromAddress } from '../src/lib/leads.js';

describe('siteStatus — sem site / só rede social / site próprio', () => {
  it.each([null, undefined, '', '   '])('sem link (%s) → none', (w) => {
    expect(siteStatus(w)).toBe('none');
  });

  it.each([
    ['https://www.instagram.com/barbeariaraiz/', 'Instagram'],
    ['instagram.com/barbeariaraiz', 'Instagram'],
    ['http://instagr.am/p/abc', 'Instagram'],
    ['https://m.facebook.com/pizzariadelta', 'Facebook'],
    ['https://web.facebook.com/people/x/123', 'Facebook'],
    ['https://fb.me/abc', 'Facebook'],
    ['https://linktr.ee/burgerdobairro', 'Linktree'],
    ['https://wa.me/5586999991234', 'WhatsApp'],
    ['https://api.whatsapp.com/send?phone=5586999991234', 'WhatsApp'],
    ['https://wa.link/abc123', 'WhatsApp'],
    ['https://www.ifood.com.br/delivery/parnaiba-pi/burger', 'iFood'],
    ['https://pedido.anota.ai/loja/smash', 'Anota AI'],
    ['https://www.goomer.app/pizzaria', 'Goomer'],
    ['https://app.cardapioweb.com/pizzaria_x', 'Cardápio Web'],
    ['https://barbearia-raiz.business.site/', 'Site grátis do Google'],
    ['https://sites.google.com/view/clinica-sorrir', 'Google Sites'],
    ['https://g.page/r/abc', 'Perfil do Google'],
    ['https://maps.app.goo.gl/xyz', 'Google Maps'],
    ['https://www.google.com/maps/place/x', 'Google Maps'],
    ['https://www.tiktok.com/@petfeliz', 'TikTok'],
    ['https://beacons.ai/navalha', 'Beacons'],
    ['https://bit.ly/3abc', 'Link encurtado'],
    ['https://booksy.com/pt-br/123_barbearia', 'Booksy'],
  ])('%s → social (%s)', (url, platform) => {
    expect(siteStatus(url)).toBe('social');
    expect(socialPlatform(url)).toBe(platform);
  });

  it.each([
    'https://www.barbeariaraiz.com.br',
    'barbeariaraiz.com.br',
    'https://fox.com.br', // contém "x.com" mas não é o X
    'https://boxx.com', // idem
    'https://instagramfotos.com.br', // contém "instagram" mas é outro domínio
    'https://www.google.com/', // google.com sem /maps
    'https://minhapizzaria.wixsite.com/site', // construtor de sites ainda é site
    'https://clinica.odo.br',
  ])('%s → site próprio', (url) => {
    expect(siteStatus(url)).toBe('site');
  });
});

describe('parseBrPhone — celular brasileiro (9º dígito)', () => {
  it.each([
    ['+55 86 99999-1234', '5586999991234'],
    ['(86) 99999-1234', '5586999991234'],
    ['(86) 9 9999-1234', '5586999991234'],
    ['86999991234', '5586999991234'],
    ['5586999991234', '5586999991234'],
    ['+55 (86) 99999-1234', '5586999991234'],
    ['086 99999-1234', '5586999991234'],
    ['0 15 86 99999-1234', '5586999991234'], // com código de operadora
    ['0xx86 99999-1234', '5586999991234'],
    ['0055 86 99999-1234', '5586999991234'],
    ['+55 11 98765-4321', '5511987654321'],
    ['(55) 99123-4567', '5555991234567'], // DDD 55 (RS) não confunde com o código do país
    ['(86) 9999-1234', '5586999991234'], // celular antigo de 8 dígitos ganha o 9
  ])('%s → celular %s', (raw, e164) => {
    const p = parseBrPhone(raw);
    expect(p).not.toBeNull();
    expect(p.mobile).toBe(true);
    expect(p.e164).toBe(e164);
  });

  it.each([
    ['(86) 3322-1234', '558633221234'],
    ['+55 86 3322-1234', '558633221234'],
    ['8633221234', '558633221234'],
    ['(11) 2345-6789', '551123456789'],
  ])('%s → fixo %s', (raw, e164) => {
    const p = parseBrPhone(raw);
    expect(p.mobile).toBe(false);
    expect(p.e164).toBe(e164);
  });

  it.each([
    ['0800 123 4567'],
    ['4004-1234'],
    ['+1 415 555 0100'], // estrangeiro
    ['(20) 99999-1234'], // DDD inexistente
    ['12345'],
    [''],
    [null],
    ['(86) 89999-1234'], // 9 dígitos sem começar com 9
  ])('%s → inválido (null)', (raw) => {
    expect(parseBrPhone(raw)).toBeNull();
  });
});

describe('isMobile / whatsappNumber', () => {
  it('usa o número internacional quando existe', () => {
    const p = { phone: '(86) 99999-1234', phoneIntl: '+55 86 99999-1234' };
    expect(isMobile(p)).toBe(true);
    expect(whatsappNumber(p)).toBe('5586999991234');
  });
  it('fixo não é WhatsApp provável, mas ainda gera número', () => {
    const p = { phone: '(86) 3322-1234' };
    expect(isMobile(p)).toBe(false);
    expect(whatsappNumber(p)).toBe('558633221234');
  });
  it('sem telefone', () => {
    expect(isMobile({})).toBe(false);
    expect(whatsappNumber({})).toBeNull();
  });
});

describe('leadScore', () => {
  const base = { rating: 4.8, reviewsCount: 200, phone: '(86) 99999-1234' };
  it('sem site > só rede social > com site', () => {
    const none = leadScore({ ...base, website: null });
    const social = leadScore({ ...base, website: 'https://instagram.com/x' });
    const site = leadScore({ ...base, website: 'https://x.com.br' });
    expect(none).toBeGreaterThan(social);
    expect(social).toBeGreaterThan(site);
  });
  it('fica entre 0 e 100', () => {
    expect(leadScore({ rating: 5, reviewsCount: 1e9, website: null, phone: '(86) 99999-1234' })).toBeLessThanOrEqual(100);
    expect(leadScore({})).toBeGreaterThanOrEqual(0);
  });
  it('celular vale mais que fixo', () => {
    expect(leadScore({ ...base, phone: '(86) 99999-1234' })).toBeGreaterThan(leadScore({ ...base, phone: '(86) 3322-1234' }));
  });
});

describe('cityFromAddress', () => {
  it('extrai a cidade do endereço do Google', () => {
    expect(cityFromAddress('Av. Pres. Vargas, 123 - Centro, Parnaíba - PI, 64200-000, Brasil')).toBe('Parnaíba');
  });
});

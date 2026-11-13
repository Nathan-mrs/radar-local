import { describe, it, expect } from 'vitest';
import { fillTemplate, MESSAGE_TEMPLATES } from '../src/lib/templates.js';

const place = {
  name: 'Barbearia Raiz',
  rating: 4.8,
  reviewsCount: 132,
  category: 'Barbearia',
  address: 'Rua X, 123 - Centro, Parnaíba - PI, 64200-000, Brasil',
};

describe('fillTemplate', () => {
  it('preenche as variáveis do negócio e do vendedor', () => {
    const tpl = MESSAGE_TEMPLATES.find((t) => t.id === 'previa');
    const out = fillTemplate(tpl.text, place, { myName: 'Nathan', myBusiness: 'NM Sites' }, 'https://x.netlify.app');
    expect(out).toContain('Aqui é Nathan, da NM Sites');
    expect(out).toContain('nota 4,8 com 132 avaliações');
    expect(out).toContain('barbearia em Parnaíba');
    expect(out).toContain('https://x.netlify.app');
  });

  it('mantém variáveis desconhecidas intactas', () => {
    expect(fillTemplate('{nada}', place, {})).toBe('{nada}');
  });
});

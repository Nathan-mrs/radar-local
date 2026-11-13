// Dados FICTÍCIOS para testar o app sem chave do Google. Nenhum negócio aqui é real.

export const DEMO_CITIES = [
  { key: 'parnaiba', name: 'Parnaíba', uf: 'PI', ddd: '86', lat: -2.9055, lng: -41.7769 },
  { key: 'sao bernardo', name: 'São Bernardo', uf: 'MA', ddd: '98', lat: -3.3614, lng: -42.4192 },
  { key: 'teresina', name: 'Teresina', uf: 'PI', ddd: '86', lat: -5.0892, lng: -42.8019 },
  { key: 'fortaleza', name: 'Fortaleza', uf: 'CE', ddd: '85', lat: -3.7319, lng: -38.5267 },
  { key: 'sao luis', name: 'São Luís', uf: 'MA', ddd: '98', lat: -2.5307, lng: -44.3068 },
  { key: 'sao paulo', name: 'São Paulo', uf: 'SP', ddd: '11', lat: -23.5505, lng: -46.6333 },
];

const NICHES = {
  barbearia: { cat: 'Barbearia', names: ['Barbearia do Zé', 'Navalha de Ouro', 'Corte Fino', 'Barber Club', 'Dom Barbeiro', 'Studio Barba', 'Barbearia Raiz', 'Old School Barber', 'Tesoura Afiada', 'Barbearia Central', 'Black Bigode', 'Barbearia Vintage'] },
  hamburgueria: { cat: 'Hamburgueria', names: ['Burger do Bairro', 'Smash House', 'Brasa Burger', 'Rei do Lanche', 'Monstro Burger', 'Point do X', 'Artesanal 86', 'Big Chapa', 'Burger Beach', 'Cheddar & Cia', 'Garagem Burger', 'Fome Zero Lanches'] },
  pizzaria: { cat: 'Pizzaria', names: ['Forno a Lenha', 'Pizza da Praça', 'Bella Napoli', 'Pizzaria Sabor', 'La Massa', 'Disk Pizza Top', 'Pizza & Prosa', 'Calabresa Dourada', 'Nonna Pizza', 'Pizzaria Delta', 'Fatia Quente', 'Pizzaria do Porto'] },
  clinica: { cat: 'Clínica odontológica', names: ['Sorriso Perfeito', 'OdontoVida', 'Clínica Dental Mais', 'Dra. Ana Odonto', 'Orto Center', 'Clínica Sorrir', 'Odonto Delta', 'Implante & Cia', 'Dental Prime', 'Clínica Bem Estar', 'Odonto Família', 'Sorriso Litoral'] },
  pet: { cat: 'Pet shop', names: ['Pet Feliz', 'Au Au Mania', 'Banho & Tosa Bicho', 'Mundo Pet', 'Patinhas', 'Pet Love Delta', 'Casa do Pet', 'Focinho Gelado', 'Bicho Mimado', 'Pet Center', 'Cão & Gato', 'Pet Amigo'] },
  default: { cat: 'Comércio local', names: ['Loja Central', 'Casa Nova', 'Ponto Certo', 'Bom Preço', 'Estrela', 'Delta Serviços', 'Mais Você', 'Point Local', 'Primeira Opção', 'Vitória', 'Bem Servir', 'Nossa Loja'] },
};

const REVIEWS = [
  'Atendimento excelente, todo mundo muito educado. Recomendo demais!',
  'Melhor da cidade, preço justo e capricho em tudo.',
  'Ambiente limpo e organizado, voltarei com certeza.',
  'Rápido e de qualidade. Só falta aceitar agendamento online.',
  'Sempre que venho saio satisfeito. Equipe nota 10.',
];

const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function rng(seed) {
  let s = 0;
  for (const c of seed) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

let lastResults = new Map();

export function demoSearch(query) {
  const q = norm(query);
  const city = DEMO_CITIES.find((c) => q.includes(c.key)) || DEMO_CITIES[0];
  const nicheKey = Object.keys(NICHES).find((k) => k !== 'default' && q.includes(k)) || 'default';
  const niche = NICHES[nicheKey];
  const rand = rng(`${nicheKey}|${city.key}`); // mesma semente = mesmos dados para o mesmo id

  const places = niche.names.map((n, i) => {
    const r = rand();
    const website = r < 0.55 ? null : r < 0.8 ? `https://instagram.com/${norm(n).replace(/[^a-z0-9]/g, '')}` : `https://www.${norm(n).replace(/[^a-z0-9]/g, '')}.com.br`;
    const mobile = rand() > 0.25;
    const num = String(Math.floor(rand() * 9000 + 1000));
    const phone = mobile ? `(${city.ddd}) 99${String(Math.floor(rand() * 900 + 100))}-${num}` : `(${city.ddd}) 3${String(Math.floor(rand() * 900 + 100))}-${num}`;
    const place = {
      id: `demo-${nicheKey}-${city.key.replace(' ', '')}-${i}`,
      name: n,
      address: `Rua Fictícia ${100 + i * 37}, Centro, ${city.name} - ${city.uf}`,
      shortAddress: `Rua Fictícia ${100 + i * 37}, Centro`,
      lat: city.lat + (rand() - 0.5) * 0.05,
      lng: city.lng + (rand() - 0.5) * 0.05,
      rating: Math.round((3.8 + rand() * 1.2) * 10) / 10,
      reviewsCount: Math.floor(5 + rand() * 400),
      website,
      phone,
      phoneIntl: `+55 ${phone.replace(/[()]/g, '')}`,
      category: niche.cat,
      mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(n + ' ' + city.name)}`,
      status: 'OPERATIONAL',
      hours: [],
      summary: '',
      reviews: [],
    };
    lastResults.set(place.id, place);
    return place;
  });
  return places;
}

/** Recria o negócio fictício a partir do id (funciona mesmo depois de reiniciar o servidor). */
function regenerate(id) {
  const m = /^demo-([a-z]+)-([a-z]+)-(\d+)$/.exec(id || '');
  if (!m) return null;
  const city = DEMO_CITIES.find((c) => c.key.replace(' ', '') === m[2]);
  if (!city) return null;
  const niche = m[1] === 'default' ? 'loja' : m[1];
  demoSearch(`${niche} ${city.key}`);
  return lastResults.get(id) || null;
}

export function demoDetails(id) {
  const p = lastResults.get(id) || regenerate(id);
  if (!p) return null;
  return {
    ...p,
    hours: ['segunda-feira: 08:00–19:00', 'terça-feira: 08:00–19:00', 'quarta-feira: 08:00–19:00', 'quinta-feira: 08:00–19:00', 'sexta-feira: 08:00–20:00', 'sábado: 08:00–17:00', 'domingo: Fechado'],
    reviews: REVIEWS.slice(0, 3 + (p.reviewsCount % 3)).map((t, i) => ({ author: ['Carlos M.', 'Juliana S.', 'Pedro A.', 'Fernanda R.', 'Lucas T.'][i], rating: 5 - (i === 3 ? 1 : 0), text: t, when: `há ${i + 1} meses` })),
  };
}

import { cityFromAddress, siteStatus } from './leads.js';

export const MESSAGE_TEMPLATES = [
  {
    id: 'previa',
    label: 'Com prévia do site',
    text: `Oi, tudo bem? Aqui é {meu_nome}{meu_negocio}.

Vi a {nome} no Google: nota {nota} com {avaliacoes} avaliações. Muito bom! Mas reparei que vocês ainda não têm um site, e quem pesquisa "{categoria} em {cidade}" acaba indo pra concorrência.

Montei uma prévia de como ficaria o site de vocês, sem compromisso: {link_previa}

Posso te mostrar como funciona?`,
  },
  {
    id: 'elogio',
    label: 'Elogio às avaliações',
    text: `Olá! Tudo bem? Sou {meu_nome}{meu_negocio}.

Os clientes de vocês falam muito bem da {nome} no Google ({nota} ⭐, {avaliacoes} avaliações). Vocês já pensaram em ter um site próprio pra transformar essas avaliações em mais clientes e pedidos no WhatsApp?

Faço isso pra negócios aqui de {cidade}. Posso te mandar um exemplo?`,
  },
  {
    id: 'direto',
    label: 'Direto ao ponto',
    text: `Oi! Sou {meu_nome}{meu_negocio} e crio sites para negócios de {cidade}.

A {nome} tem ótimas avaliações, mas não aparece com site no Google. Faço o site completo, com botão de WhatsApp e localização, por R$ {preco}/mês, já com hospedagem e ajustes inclusos.

Quer ver uma prévia?`,
  },
  {
    id: 'social',
    label: 'Só tem Instagram',
    text: `Oi, tudo bem? Aqui é {meu_nome}{meu_negocio}.

Achei a {nome} no Google ({nota} ⭐) e vi que o link de vocês leva pro Instagram. Funciona, mas quem pesquisa no Google não vê preços, horários e serviços de forma rápida, e o Instagram não aparece bem nas buscas.

Fiz uma prévia de um site simples pra vocês: {link_previa}

Posso te explicar como ficaria?`,
  },
];

export function fillTemplate(text, place, settings, previewLink = '') {
  const vars = {
    nome: place.name,
    nota: place.rating ? String(place.rating).replace('.', ',') : '—',
    avaliacoes: place.reviewsCount ?? 0,
    categoria: (place.category || 'negócio').toLowerCase(),
    cidade: cityFromAddress(place.address) || 'sua cidade',
    meu_nome: settings.myName || '[seu nome]',
    meu_negocio: settings.myBusiness ? `, da ${settings.myBusiness}` : '',
    preco: settings.price || '197',
    link_previa: previewLink || '[link da prévia]',
  };
  return text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
}

const PALETTES = [
  { match: /barb/i, desc: 'preto fosco, dourado (#C9A227) e branco; visual masculino, premium e urbano' },
  { match: /hamb|lanch|burg/i, desc: 'vermelho (#E63946), amarelo mostarda (#F4A261) e preto; visual apetitoso, com fotos grandes de comida' },
  { match: /pizz/i, desc: 'vermelho tomate, verde manjericão e creme; visual quente, artesanal e italiano' },
  { match: /odont|dent|clín|clin|médic|medic|saúde|saude/i, desc: 'azul petróleo (#0E7490), branco e verde água; visual limpo, confiável e acolhedor' },
  { match: /pet|vet/i, desc: 'verde (#16A34A), amarelo e branco; visual alegre, leve e amigável' },
  { match: /restaur|açaí|acai|café|cafe|padar|doce|confeit/i, desc: 'tons terrosos, creme e um destaque em laranja; visual aconchegante' },
  { match: /salão|salao|beleza|estética|estetica|unha|cabel/i, desc: 'nude, rosé (#E8A0A8) e dourado suave; visual elegante e feminino' },
  { match: /academ|fit|crossfit/i, desc: 'preto, cinza grafite e verde neon (#A3E635); visual energético' },
];

export function paletteFor(category = '') {
  return (PALETTES.find((p) => p.match.test(category)) || { desc: 'uma paleta moderna com uma cor de destaque que combine com o segmento' }).desc;
}

export function buildSitePrompt(place, settings) {
  const city = cityFromAddress(place.address);
  const reviews = (place.reviews || []).filter((r) => r.text).slice(0, 4);
  const status = siteStatus(place.website);
  const lines = [
    `Crie um site profissional de uma página (landing page), responsivo e mobile-first, para um negócio local real. Escreva todo o conteúdo em português do Brasil.`,
    ``,
    `## Dados do negócio`,
    `- Nome: ${place.name}`,
    `- Segmento: ${place.category || 'negócio local'}`,
    `- Cidade: ${city || '—'}`,
    `- Endereço: ${place.address || '—'}`,
    `- Telefone/WhatsApp: ${place.phone || '—'}`,
    `- Nota no Google: ${place.rating ?? '—'} (${place.reviewsCount ?? 0} avaliações)`,
    place.summary ? `- Descrição: ${place.summary}` : null,
    status === 'social' ? `- Link atual: ${place.website} (hoje só usam rede social)` : null,
    place.hours?.length ? `- Horário de funcionamento:\n${place.hours.map((h) => `  - ${h}`).join('\n')}` : null,
    place.mapsUrl ? `- Google Maps: ${place.mapsUrl}` : null,
    ``,
    reviews.length ? `## Avaliações reais de clientes (use como depoimentos, com o primeiro nome)` : null,
    ...reviews.map((r) => `- ${r.author} (${r.rating}★): "${r.text.replace(/\s+/g, ' ').slice(0, 280)}"`),
    reviews.length ? `` : null,
    `## Estrutura`,
    `1. Hero: nome do negócio, uma frase de impacto sobre o que fazem em ${city || 'na cidade'}, selo "${place.rating ?? '5,0'} ★ no Google" e botão principal "Chamar no WhatsApp".`,
    `2. Serviços/produtos: 4 a 6 cards com os serviços típicos de ${place.category || 'o segmento'} (escreva textos plausíveis e fáceis de editar).`,
    `3. Por que escolher a gente: 3 diferenciais tirados das avaliações dos clientes.`,
    `4. Depoimentos: carrossel ou grid com as avaliações acima.`,
    `5. Galeria: 6 espaços de imagem com placeholders do segmento (o dono vai trocar pelas fotos reais).`,
    `6. Horários e localização: horário de funcionamento, endereço e botão "Como chegar" abrindo o Google Maps.`,
    `7. CTA final e rodapé com WhatsApp, endereço e redes sociais.`,
    ``,
    `## Design`,
    `- Paleta: ${paletteFor(place.category)}.`,
    `- Tipografia moderna e legível, bastante espaço em branco, animações sutis de entrada ao rolar.`,
    `- Botão flutuante de WhatsApp fixo no canto inferior direito em todas as telas.`,
    ``,
    `## Técnico`,
    `- Todos os botões de WhatsApp devem abrir: https://wa.me/${(place.phoneIntl || place.phone || '').replace(/\D/g, '').replace(/^(?!55)/, '55')}?text=${encodeURIComponent(`Olá! Vim pelo site da ${place.name} e gostaria de mais informações.`)}`,
    `- SEO local: <title> "${place.name} | ${place.category || 'Negócio'} em ${city}", meta description com cidade e segmento, dados estruturados schema.org LocalBusiness com endereço, telefone, horário e nota.`,
    `- Carregamento rápido, imagens com lazy loading, acessível (contraste e textos alternativos).`,
    `- Sem login, sem banco de dados: site estático pronto para publicar.`,
  ];
  return lines.filter((l) => l !== null).join('\n');
}

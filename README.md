# Radar Local

Encontre negócios **bem avaliados no Google que não têm site** (ou só têm Instagram), veja tudo num globo, aborde pelo WhatsApp com mensagem pronta e gere o **prompt** e uma **prévia do site** em um clique.

Feito para quem vende sites para negócios locais.

## O que ele faz

- **Busca com globo**: digite "barbearia em Parnaíba". O globo gira, voa até a cidade e marca os negócios (verde = sem site, amarelo = só rede social, cinza = tem site).
- **Filtros**: sem site / só rede social, nota mínima, número mínimo de avaliações, só celular.
- **Pontuação do lead (0–100)**: combina nota, número de avaliações, falta de site e telefone celular. Os melhores aparecem primeiro.
- **Detecta "WhatsApp provável"**: número celular (9 dígitos começando com 9) contra telefone fixo.
- **Mensagens de WhatsApp**: 4 modelos (com prévia, elogio às avaliações, direto, só tem Instagram), preenchidos com nome, nota, cidade e seu preço. Você revisa e envia uma por vez (sem disparo em massa, que é o que faz o número ser banido).
- **Prompt do site**: um prompt completo para Lovable, Bolt, v0 ou Claude, com as avaliações reais, os horários, a paleta do segmento, SEO local e o link do WhatsApp.
- **Prévia instantânea**: gera um site de uma página com os dados do negócio. Dá para abrir, baixar o HTML e publicar de graça no [Netlify Drop](https://app.netlify.com/drop) para mandar o link ao dono.
- **Funil (mini CRM)**: Novo → Abordado → Respondeu → Proposta → Fechado/Perdido, com anotações, taxa de resposta, receita recorrente e exportação em CSV. Tudo fica salvo no seu navegador.

## Como rodar

Precisa do [Node.js 20+](https://nodejs.org).

```bash
npm install
cp .env.example .env      # no Windows: copy .env.example .env
npm run dev
```

Abra http://localhost:5173

**Sem chave do Google, o app roda em modo demo**, com negócios fictícios, para você testar a interface.

### Ligando a busca real (Google Places API)

1. Entre em https://console.cloud.google.com, crie um projeto e ative o faturamento (o Google pede cartão, mas existe uma cota gratuita mensal).
2. Em **APIs e serviços → Biblioteca**, ative a **Places API (New)**.
3. Em **Credenciais**, crie uma **chave de API** e restrinja ela à Places API (New).
4. Cole a chave no `.env`: `GOOGLE_PLACES_API_KEY=sua_chave`.
5. Reinicie o `npm run dev`. O canto superior vai mostrar "Google ativo".

> **Custo**: cada busca usa de 1 a 3 requisições (20 resultados cada; ajuste `MAX_PAGES` no `.env`). Abrir um negócio usa mais 1 requisição (avaliações e horários), só quando você clica. O contador no topo mostra quantas requisições você fez. Confira os preços e a cota gratuita atuais em https://developers.google.com/maps/billing-and-pricing/pricing. **Coloque um limite de orçamento e de cota no Google Cloud** para não ter surpresa.

### Rodar como app único (produção)

```bash
npm run build
npm start          # http://localhost:3001
```

## Estrutura

```
server/index.js      proxy da Google Places API (a chave nunca vai pro navegador)
server/demo.js       dados fictícios do modo demo
src/components/      Globo (MapLibre + OpenFreeMap), cards, painel do lead, funil
src/lib/leads.js     classificação de site, celular, pontuação
src/lib/templates.js mensagens de WhatsApp e prompt do site
src/lib/preview.js   gerador da prévia em HTML
```

## Boas práticas e limites

- **Termos do Google**: os dados do Places não podem ser revendidos nem guardados como base própria; só o `place_id` pode ser guardado indefinidamente. O funil guarda um resumo (nome e telefone) só no seu navegador, para uso pessoal. Se for transformar isto em SaaS, revise os [termos da Google Maps Platform](https://cloud.google.com/maps-platform/terms).
- **LGPD**: o telefone de muitos MEIs é pessoal. Faça abordagens individuais e relevantes, e pare se a pessoa pedir.
- **WhatsApp**: envie manualmente, poucas mensagens por dia no começo, e personalize. Disparo automático para números frios leva a banimento.

## Licença

MIT

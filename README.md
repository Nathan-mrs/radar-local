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
- **Funil (mini CRM)**: Novo → Abordado → Respondeu → Proposta → Fechado/Perdido, com anotações, histórico de status, taxa de resposta, receita recorrente e exportação em CSV. Fica salvo num **banco SQLite** (`data/radar.db`): sobrevive a reiniciar o servidor e a trocar de navegador. Se você usava a versão antiga, o funil que estava no navegador é **importado automaticamente** na primeira abertura.

## Como rodar

Precisa do [Node.js 22.13+](https://nodejs.org) (testado no Node 26). Comandos para o **PowerShell**:

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Testes: `npm test`.

Abra http://localhost:5173

**Sem chave do Google, o app roda em modo demo**, com negócios fictícios, para você testar a interface.

### Ligando a busca real (Google Places API)

O passo a passo completo, com links diretos, está no app em **⚙ Ajustes → Configurar Google**. O botão **Testar chave** usa a chamada gratuita da API (Text Search “IDs Only”) e explica cada erro comum: chave inválida, API não ativada, faturamento desligado, chave restrita a site ou IP e cota estourada.

1. Em https://console.cloud.google.com crie um projeto e ative o **faturamento** (o Google pede cartão mesmo dentro da cota grátis).
2. Ative a **Places API (New)** (não a antiga “Places API”).
3. Em **Credenciais**, crie uma **chave de API**. Restrinja a API à Places API (New). Na restrição de aplicativo, use “Nenhuma” (local) ou “Endereços IP” (servidor). **Não** use “referenciadores HTTP”: a chamada sai do servidor e seria bloqueada.
4. Cole a chave no `.env` (`GOOGLE_PLACES_API_KEY=...`) e reinicie o `npm run dev`.

### Custos e limites

| O que você faz | SKU do Google | Referência (US$/1.000) | Grátis/mês |
|---|---|---|---|
| Busca (cada página de 20) | Text Search Enterprise | 35 | 1.000 |
| Abrir um lead (avaliações e horários) | Place Details Enterprise + Atmosphere | 25 | 1.000 |
| Abrir o funil (nome e endereço de cada lead, 1 por lead a cada 15 min) | Place Details Pro | 17 | 5.000 |
| Varredura: limites da cidade | Place Details Essentials (+ 1 Text Search IDs Only grátis) | 5 | 10.000 |
| Testar chave | Text Search IDs Only | grátis | ilimitado |

- A lista precisa de `websiteUri`, telefone e nota, que são campos **Enterprise**. Avaliações e horários ficam só nos detalhes. Cada campo está documentado em `server/services/google/fields.js`.
- **Contador persistente** por dia, mês e tipo (`data/usage.json`) e **limites** `DAILY_REQUEST_LIMIT` e `MONTHLY_REQUEST_LIMIT` no `.env`. O topo do app mostra o uso de hoje e do mês com custo **estimado**; a tabela de preços é configurável no `.env`.
- **Cache de 15 min** em memória: repetir a mesma busca ou reabrir o mesmo lead não paga de novo.
- Os valores são de referência (nov/2026). Os preços oficiais estão em https://developers.google.com/maps/billing-and-pricing/pricing. **Configure um orçamento com alerta no Google Cloud.**

### Varredura da cidade (busca em grade)

A Text Search devolve no máximo 60 resultados. Marque **“Varredura da cidade inteira”**, digite `barbearia em Parnaíba PI` e o app:
1. acha os limites da cidade (1 requisição barata);
2. divide a área em células de ~2,5 km e mostra **quantas requisições vai gastar e o custo estimado**;
3. só busca depois que você confirma, juntando e deduplicando os resultados.

### Rodar como app único (produção)

```bash
npm run build
npm start          # http://localhost:3001
```

### Protegendo com senha (quando publicar)

Defina `APP_PASSWORD` no `.env` (mínimo de 8 caracteres). O app passa a pedir login e guarda a sessão num cookie **httpOnly** assinado, válido por `SESSION_DAYS`. Depois de 5 senhas erradas, bloqueia por 15 minutos. Sem a variável, o app fica aberto, para uso local.

## Estrutura

```
server/
  index.js            sobe o servidor (a chave nunca vai para o navegador)
  config.js           lê e valida o .env com zod (erro claro no boot)
  container.js        cria os serviços (banco, Google, CRM…)
  app.js              monta o Express: middlewares + rotas
  routes/             places (busca, varredura, detalhes) · leads · settings/auth · system (status, uso, buscas)
  services/           google/ (field masks por SKU, erros, retry) · leads (CRM) · store (buscas, ajustes, uso) · sweep · cache
  middlewares/        validação zod · erros centralizados · logs · login
  db/index.js         SQLite (node:sqlite) e migrações
  demo.js             dados fictícios do modo demo
src/
  components/         globo (MapLibre + OpenFreeMap), cards, painel do lead, funil, ajustes, login
  lib/                leads.js (classificação), templates.js, preview.js, api.js, useAppData.js
tests/                Vitest, com o Google mockado e banco em memória
```

### API

| Método | Rota | O que faz |
|---|---|---|
| GET | `/api/status` · `/api/usage` | modo, limites e uso do Google |
| GET | `/api/health/google` | testa a chave (chamada gratuita) |
| POST | `/api/search` | busca (1 a 3 páginas) |
| POST | `/api/sweep/estimate` · `/api/sweep` | varredura: estimativa e execução (exige `confirm: true`) |
| GET | `/api/place/:id` | detalhes do negócio |
| GET · PATCH · DELETE | `/api/leads` · `/api/leads/:placeId` | funil (`?include=place` traz nome e endereço) |
| GET | `/api/leads/export.csv` | exporta o funil |
| GET | `/api/searches` | histórico das suas buscas |
| GET · PUT | `/api/settings` | seus ajustes |
| POST | `/api/auth/login` · `/api/auth/logout` | login (se houver `APP_PASSWORD`) |

## Boas práticas e limites

- **Termos do Google**: os dados do Places não podem ser revendidos nem guardados como base própria; só o `place_id` pode ser guardado indefinidamente. Por isso o banco guarda **só o `place_id` e o que você escreveu** (status, notas, prévia, follow-up). O nome e o endereço que aparecem no funil são buscados no Google quando você abre o funil (Place Details Pro, a faixa mais barata com nome, com cache de 15 min em memória). O telefone só é buscado quando você abre o lead. O CSV exporta seus dados mais o link do Google Maps de cada lead, e não o conteúdo do Places. Se for transformar isto em SaaS, revise os [termos da Google Maps Platform](https://cloud.google.com/maps-platform/terms).
- **LGPD**: o telefone de muitos MEIs é pessoal. Faça abordagens individuais e relevantes, e pare se a pessoa pedir.
- **WhatsApp**: envie manualmente, poucas mensagens por dia no começo, e personalize. Disparo automático para números frios leva a banimento.

## Licença

MIT

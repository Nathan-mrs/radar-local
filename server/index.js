import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { demoSearch, demoDetails } from './demo.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json());

const API_KEY = (process.env.GOOGLE_PLACES_API_KEY || '').trim();
const PORT = Number(process.env.PORT || 3001);
const MAX_PAGES = Math.min(3, Math.max(1, Number(process.env.MAX_PAGES || 3)));
const MODE = API_KEY ? 'live' : 'demo';

// Contador simples de requisições pagas feitas desde que o servidor subiu.
let googleCalls = 0;

const SEARCH_FIELDS = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.shortFormattedAddress',
  'places.location',
  'places.rating',
  'places.userRatingCount',
  'places.websiteUri',
  'places.nationalPhoneNumber',
  'places.internationalPhoneNumber',
  'places.primaryTypeDisplayName',
  'places.googleMapsUri',
  'places.businessStatus',
  'nextPageToken',
].join(',');

const DETAIL_FIELDS = [
  'id',
  'displayName',
  'formattedAddress',
  'location',
  'rating',
  'userRatingCount',
  'websiteUri',
  'nationalPhoneNumber',
  'internationalPhoneNumber',
  'primaryTypeDisplayName',
  'googleMapsUri',
  'regularOpeningHours.weekdayDescriptions',
  'editorialSummary',
  'reviews',
].join(',');

function normalizePlace(p) {
  return {
    id: p.id,
    name: p.displayName?.text || 'Sem nome',
    address: p.formattedAddress || '',
    shortAddress: p.shortFormattedAddress || p.formattedAddress || '',
    lat: p.location?.latitude ?? null,
    lng: p.location?.longitude ?? null,
    rating: p.rating ?? null,
    reviewsCount: p.userRatingCount ?? 0,
    website: p.websiteUri || null,
    phone: p.nationalPhoneNumber || null,
    phoneIntl: p.internationalPhoneNumber || null,
    category: p.primaryTypeDisplayName?.text || '',
    mapsUrl: p.googleMapsUri || null,
    status: p.businessStatus || 'OPERATIONAL',
    hours: p.regularOpeningHours?.weekdayDescriptions || [],
    summary: p.editorialSummary?.text || '',
    reviews: (p.reviews || []).map((r) => ({
      author: r.authorAttribution?.displayName || 'Cliente',
      rating: r.rating,
      text: r.text?.text || r.originalText?.text || '',
      when: r.relativePublishTimeDescription || '',
    })),
  };
}

async function google(url, { method = 'GET', body, fieldMask }) {
  googleCalls++;
  const res = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': API_KEY,
      'X-Goog-FieldMask': fieldMask,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `Erro ${res.status} na Google Places API`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return data;
}

app.get('/api/status', (_req, res) => {
  res.json({ mode: MODE, maxPages: MAX_PAGES, googleCalls });
});

app.post('/api/search', async (req, res) => {
  const query = String(req.body?.query || '').trim();
  const pages = Math.min(MAX_PAGES, Math.max(1, Number(req.body?.pages || MAX_PAGES)));
  if (query.length < 3) return res.status(400).json({ error: 'Digite o que procurar, ex.: "barbearia em Parnaíba"' });

  try {
    if (MODE === 'demo') {
      return res.json({ mode: MODE, query, places: demoSearch(query), googleCalls });
    }
    const all = [];
    let pageToken;
    for (let i = 0; i < pages; i++) {
      const data = await google('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        fieldMask: SEARCH_FIELDS,
        body: { textQuery: query, languageCode: 'pt-BR', regionCode: 'BR', pageSize: 20, ...(pageToken ? { pageToken } : {}) },
      });
      all.push(...(data.places || []).map(normalizePlace));
      pageToken = data.nextPageToken;
      if (!pageToken) break;
    }
    const unique = [...new Map(all.map((p) => [p.id, p])).values()].filter((p) => p.status !== 'CLOSED_PERMANENTLY');
    res.json({ mode: MODE, query, places: unique, googleCalls });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// Detalhes (avaliações e horários) — só é chamado quando você abre um negócio, pra economizar.
app.get('/api/place/:id', async (req, res) => {
  try {
    if (MODE === 'demo') return res.json({ place: demoDetails(req.params.id), googleCalls });
    const data = await google(
      `https://places.googleapis.com/v1/places/${encodeURIComponent(req.params.id)}?languageCode=pt-BR&regionCode=BR`,
      { fieldMask: DETAIL_FIELDS }
    );
    res.json({ place: normalizePlace(data), googleCalls });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// Em produção (npm run build && npm start) o próprio servidor entrega o front.
const dist = path.join(__dirname, '..', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.listen(PORT, () => {
  console.log(`\n  Radar Local rodando em http://localhost:${PORT}  (modo: ${MODE === 'live' ? 'Google Places' : 'DEMO — dados fictícios'})\n`);
});

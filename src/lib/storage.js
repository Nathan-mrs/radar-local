// Tudo fica no navegador (localStorage). Nada vai pra servidor nenhum.
// Do Google, guardamos só o place_id + o que VOCÊ escreveu (status, notas) e nome/telefone pra você se achar no funil.

const KEY_CRM = 'radar.crm.v1';
const KEY_SETTINGS = 'radar.settings.v1';

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* sem storage disponível */
  }
}

export const STAGES = [
  { id: 'novo', label: 'Novo', color: '#a1a1aa' },
  { id: 'abordado', label: 'Abordado', color: '#60a5fa' },
  { id: 'respondeu', label: 'Respondeu', color: '#facc15' },
  { id: 'proposta', label: 'Proposta enviada', color: '#c084fc' },
  { id: 'fechado', label: 'Fechado', color: '#22c55e' },
  { id: 'perdido', label: 'Perdido', color: '#f87171' },
];

export function loadCrm() {
  return read(KEY_CRM, {});
}
export function saveCrm(crm) {
  write(KEY_CRM, crm);
}

export const DEFAULT_SETTINGS = {
  myName: '',
  myBusiness: '',
  price: '197',
  setup: '0',
  minRating: 4.3,
  minReviews: 20,
  siteFilter: 'sem-site-ou-social',
  onlyMobile: false,
};
export function loadSettings() {
  return { ...DEFAULT_SETTINGS, ...read(KEY_SETTINGS, {}) };
}
export function saveSettings(s) {
  write(KEY_SETTINGS, s);
}

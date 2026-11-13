// Field masks da Places API (New) — peça SÓ o que usa.
//
// A cobrança é por requisição, no SKU do campo MAIS CARO do field mask (os níveis são cumulativos):
//   Essentials IDs Only < Essentials < Pro < Enterprise < Enterprise + Atmosphere
// Fontes oficiais (consultadas em nov/2026):
//   https://developers.google.com/maps/documentation/places/web-service/text-search
//   https://developers.google.com/maps/documentation/places/web-service/place-details
//   https://developers.google.com/maps/billing-and-pricing/pricing
// Preço de referência por 1.000 req. (faixa 0–100 mil) e cota grátis/mês:
//   Text Search Essentials IDs Only ...... grátis, ilimitado
//   Text Search Enterprise ............... US$ 35, 1.000 grátis
//   Place Details Essentials ............. US$ 5, 10.000 grátis
//   Place Details Pro .................... US$ 17, 5.000 grátis
//   Place Details Enterprise + Atmosphere  US$ 25, 1.000 grátis

/**
 * LISTA de resultados (Text Search) → SKU "Text Search Enterprise".
 * Não dá para descer de nível: classificar o lead exige websiteUri, telefone e nota, que são Enterprise.
 * Os campos Pro/IDs abaixo não encarecem (o SKU já é Enterprise), mas evitamos tudo que é Atmosphere.
 */
export const SEARCH_FIELDS = [
  'places.id', //                        IDs Only
  'nextPageToken', //                    IDs Only
  'places.displayName', //               Pro
  'places.formattedAddress', //          Pro
  'places.shortFormattedAddress', //     Pro
  'places.location', //                  Pro
  'places.primaryTypeDisplayName', //    Pro
  'places.googleMapsUri', //             Pro
  'places.businessStatus', //            Pro (para descartar fechados permanentemente)
  'places.websiteUri', //                Enterprise ← essencial: sem site / rede social / site
  'places.nationalPhoneNumber', //       Enterprise ← essencial: WhatsApp provável
  'places.internationalPhoneNumber', //  Enterprise
  'places.rating', //                    Enterprise ← essencial: pontuação
  'places.userRatingCount', //           Enterprise ← essencial: pontuação
  // NÃO pedir aqui: reviews/editorialSummary (Atmosphere) nem horários — ficam nos detalhes.
].join(',');

/**
 * DETALHES do lead (quando você abre o painel) → SKU "Place Details Enterprise + Atmosphere".
 * Só aqui pedimos avaliações (Atmosphere) e horários (Enterprise), que alimentam o prompt e a prévia.
 */
export const DETAIL_FIELDS = [
  'id',
  'displayName', //                               Pro
  'formattedAddress', //                          Essentials
  'shortFormattedAddress', //                     Essentials
  'location', //                                  Essentials
  'primaryTypeDisplayName', //                    Pro
  'googleMapsUri', //                             Pro
  'businessStatus', //                            Pro
  'websiteUri', //                                Enterprise
  'nationalPhoneNumber', //                       Enterprise
  'internationalPhoneNumber', //                  Enterprise
  'rating', //                                    Enterprise
  'userRatingCount', //                           Enterprise
  'regularOpeningHours.weekdayDescriptions', //   Enterprise
  'editorialSummary', //                          Enterprise + Atmosphere
  'reviews', //                                   Enterprise + Atmosphere
].join(',');

/** Resumo para o FUNIL (nome e endereço, sem telefone) → SKU "Place Details Pro". */
export const BASIC_DETAIL_FIELDS = [
  'id',
  'displayName', //             Pro
  'primaryTypeDisplayName', //  Pro
  'googleMapsUri', //           Pro
  'formattedAddress', //        Essentials
  'shortFormattedAddress', //   Essentials
  'location', //                Essentials
].join(',');

/** Geocodificação, passo 1: achar o place_id da cidade → "Text Search Essentials IDs Only" (grátis). */
export const GEOCODE_SEARCH_FIELDS = 'places.id';

/** Geocodificação, passo 2: viewport/centro da cidade → "Place Details Essentials" (o pago mais barato). */
export const GEOCODE_DETAIL_FIELDS = 'id,formattedAddress,location,viewport';

/** Verificação da chave → "Text Search Essentials IDs Only" (grátis e ilimitado). */
export const HEALTH_FIELDS = 'places.id';

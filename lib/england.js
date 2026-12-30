// England, Schottland und Wales: OpenStreetMap-Einträge für den englischen Bereich (/england) einordnen.
// Genutzt vom monatlichen Kartendaten-Lauf (scripts/england-orte-bauen.mjs). Grundsatz wie überall: keine Handelsketten (brand).
const KETTE = (t) => Boolean(t.brand || t['brand:wikidata']);
const ZU = /^\s*(?:(?:24\/7|Mo-Su)\s+)?(?:closed|off)\b(?!.*\d:)|permanently closed/i;
const KEIN_MARKT = /flea|antique|craft|car boot|christmas|cattle|livestock|car park|supermarket|\b(?:tesco|asda|aldi|lidl)\b/i;

/** Gesund einkaufen: Hofladen, Markt, Gemüseladen, Naturkost, Fisch, Honig → Art oder null. */
export function shopKind(t = {}) {
  if (KETTE(t) || !t.name || t.access === 'private' || ZU.test(t.opening_hours || '')) return null;
  if (t.amenity === 'marketplace') return KEIN_MARKT.test(t.name) ? null : 'market';
  if (t.shop === 'farm') return 'farm';
  if (t.shop === 'greengrocer') return 'greengrocer';
  if (t.shop === 'health_food' || t.shop === 'organic' || (t.shop && t.organic === 'only' && /^(food|deli|convenience|supermarket)$/.test(t.shop))) return 'wholefood';
  if (t.shop === 'seafood') return 'fish';
  if (t.shop === 'honey') return 'honey';
  return null;
}

const ADEL = /^(castle|manor|stately_home|palace|fort|monastery|abbey|city_gate|house|building)$/;
const PFLEGER = /national trust|english heritage|cadw|historic (environment )?scotland|royal palaces/i;
const PARK_ZU = /(theme park|alton towers|thorpe park|legoland|chessington|play ?ground|recreation ground)/i;
const SPORT = { climbing_adventure: 'Treetop adventure', karting: 'Karting', canoe: 'Canoeing' };
const ACTION = { ice_rink: 'Ice rink', escape_game: 'Escape room', trampoline_park: 'Trampoline park', miniature_golf: 'Mini golf' };
const SOMMER = new Set(['Treetop adventure', 'Canoeing', 'Mini golf', 'Zip line']);

/** Ausflugsziel → { kind, what, summer } oder null. Die Arten heißen wie in public/genuss-core.js. */
export function placeKind(t = {}) {
  if (!t.name || KETTE(t) || t.shop || /^(private|no)$/.test(t.access || '') || ZU.test(t.opening_hours || '') || t.disused === 'yes' || PARK_ZU.test(t.name)) return null;
  if (/^(restaurant|cafe|fast_food|bar|pub)$/.test(t.amenity || '')) return null;
  const wiki = Boolean(t.wikipedia || t.wikidata);
  const besuch = /^(attraction|museum)$/.test(t.tourism || '') || PFLEGER.test(t.operator || '');
  const sport = String(t.sport || '').split(';').map((x) => x.trim()).find((x) => SPORT[x]);
  const action = ACTION[t.leisure] || (t.aerialway === 'zip_line' ? 'Zip line' : sport && t.club == null ? SPORT[sport] : null);
  if (action) return { kind: 'action', what: action, ...(SOMMER.has(action) ? { summer: true } : {}) };
  if (t.attraction) return null; // einzelne Fahrgeschäfte
  if (t.tourism === 'zoo') return { kind: 'tiere', what: /farm/i.test(t.name) ? 'Farm park' : 'Zoo or wildlife park' };
  // Bewohnte Häuser und bloße Denkmäler sind kein Ziel: nur, was man besuchen kann.
  if (t.historic && ADEL.test(t.historic) && (besuch || (t.historic === 'castle' && t.wikipedia))) return { kind: 'burg', what: /castle|fort/i.test(`${t.historic} ${t.name}`) && !/^(house|building|manor)$/.test(t.historic) ? 'Castle' : 'Historic house' };
  if (t.historic === 'ruins' && besuch) return { kind: 'burg', what: 'Ruins' };
  if (t.tourism === 'museum') return { kind: 'museum', what: 'Museum' };
  if (t.tourism === 'viewpoint') return { kind: 'aussicht', what: 'Viewpoint' };
  if (t.man_made === 'tower' && t['tower:type'] === 'observation') return { kind: 'aussicht', what: 'Viewing tower' };
  if (t.waterway === 'waterfall') return { kind: 'wasser', what: 'Waterfall' };
  if (t.natural === 'beach' && wiki) return { kind: 'wasser', what: 'Beach' };
  if (t.natural === 'water' && /^(lake|reservoir)$/.test(t.water || '') && t.wikipedia) return { kind: 'wasser', what: 'Lake' };
  if (t['garden:type'] === 'botanical') return { kind: 'park', what: 'Botanical garden' };
  if (t.man_made === 'lighthouse' && wiki) return { kind: 'kurios', what: 'Lighthouse' };
  if (/^(windmill|watermill)$/.test(t.man_made || '') && wiki) return { kind: 'kurios', what: t.man_made === 'windmill' ? 'Windmill' : 'Watermill' };
  if (/^(park|garden)$/.test(t.leisure || '') && (t.wikipedia || (t.leisure === 'garden' && besuch))) return { kind: 'park', what: t.leisure === 'park' ? 'Park' : 'Garden' };
  if (t.leisure === 'nature_reserve' && wiki) return { kind: 'natur', what: 'Nature reserve' };
  if (t.tourism === 'attraction' && wiki) return { kind: 'kurios', what: t.historic === 'archaeological_site' ? 'Ancient site' : 'Local gem' };
  return null;
}

/** Bekanntheit grob schätzen; bestimmt, was je Kachel übrig bleibt und zuerst vorgeschlagen wird. */
export function fame(t) {
  let p = t.wikipedia ? 3 : t.wikidata ? 1.5 : 0;
  if (PFLEGER.test(t.operator || '')) p += 1.5;
  if (t.tourism === 'attraction') p += 0.5;
  if (t.website || t['contact:website']) p += 0.5;
  if (t.opening_hours) p += 0.5;
  if (t.leisure === 'nature_reserve' && !t.wikipedia) p -= 1;
  return p;
}

export function safeUrl(u) {
  if (!u) return '';
  try {
    const url = new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`);
    return /^https?:$/.test(url.protocol) ? url.href.slice(0, 200) : '';
  } catch { return ''; }
}

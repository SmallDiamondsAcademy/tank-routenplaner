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
const PARK_ZU = /(alton towers|thorpe park|legoland|chessington|recreation ground)/i;
const SPORT = { climbing_adventure: 'Treetop adventure', karting: 'Karting', canoe: 'Canoeing' };
const ACTION = { ice_rink: 'Ice rink', escape_game: 'Escape room', trampoline_park: 'Trampoline park', miniature_golf: 'Mini golf' };
const SOMMER = new Set(['Treetop adventure', 'Canoeing', 'Mini golf', 'Zip line']);

// Orte für Kinder. Gewöhnliche Spielplätze sind kein Ausflugsziel, nur besondere.
const PLAY_SPECIAL = /adventure|splash|water play|paddling|woodland play|pirate|diana, princess|castle play|natural play|nature play/i;
const PLAY_INDOORS = /indoor|soft ?play|play ?(barn|centre|center|house|world|zone)/i;
const POOL = /pool|baths?\b|lido|swim|aqua|leisure centre/i;
const NO_POOL = /club|school|academy|college|university|hotel|spa\b|health|fitness|private|former|third space|david lloyd|nuffield|virgin active|bannatyne|holiday|caravan|camp/i;
const KIDS_MUSEUM = /child|kids|toy|doll|teddy|railway|train|transport|science|discovery|natural history|dinosaur|fire|space|aviation|air museum|living|young|eureka|interactive|football|chocolate/i;
const TRAIL = /barefoot|gruffalo|sculpture trail|fairy trail|pixie/i;
// Namen, hinter denen kein Ausflug für Familien steckt: Teile von Anlagen, Hotel- und Vereinsbecken, Figuren am Weg.
const GENERIC_POOL = /^(the )?((swimming|paddling|training|teaching|learner|outdoor|indoor|open[- ]air|main|small|big|large|kids?|children'?s|toddlers?|fun|heated) )*(pool|baths?)s?$/i;
const NO_KIDS = {
  'Family trail': (n) => !/\b(trail|walk)\b/i.test(n) || /^ramp/i.test(n),
  'Miniature railway': (n) => !/rail(way|road)|line\b|express|engineer|train\b/i.test(n) || /tunnel|bridge|turntable|\btrack|extension|closed|depot|shed|private|club|terminus|level/i.test(n),
  'Swimming pool': (n) => GENERIC_POOL.test(n),
  Lido: (n) => GENERIC_POOL.test(n),
  'Water park': (n) => GENERIC_POOL.test(n) || /wake|water ?sports?|subtropical|lodges|lagoon/i.test(n),
  'Family park': (n) => /arcade|\baxe\b|escape|seasonal|winter wonderland|fair ?ground|fun ?fair|\bspy\b|climbing frame|\bvr\b|butlin|festival/i.test(n),
  Museum: (n) => /curiosities|depot|workshop|ticket|firepower|exhibition space|chelsea space|military|army/i.test(n),
};
/** Steht hinter diesem Namen doch kein Ausflug mit Kindern? */
export const noKids = (what, name) => Boolean(NO_KIDS[what]?.(name));

function kidsKind(t) {
  const kid = kidsPlace(t);
  return kid?.kind === 'kinder' && noKids(kid.what, t.name) ? null : kid;
}
function kidsPlace(t) {
  const n = t.name;
  if (t.club || /school|kindergarten|parking/.test(t.amenity || '')) return null;
  const k = (what, extra) => ({ kind: 'kinder', what, ...extra });
  if (t.leisure === 'indoor_play' || (t.leisure === 'playground' && (t.indoor === 'yes' || PLAY_INDOORS.test(n)))) return k('Indoor play');
  if (t.leisure === 'playground') return PLAY_SPECIAL.test(n) || t.wikipedia || t.wikidata ? k(/splash|water play|paddling/i.test(n) ? 'Water play' : 'Adventure playground', /splash|water play|paddling/i.test(n) ? { summer: true } : {}) : null;
  if (t.leisure === 'water_park') return k('Water park');
  if (/^(sports_centre|swimming_pool)$/.test(t.leisure || '') && /swimming/.test(`${t.sport || ''}${t.leisure}`) && POOL.test(n) && !NO_POOL.test(n)) return k(/lido|outdoor|open[- ]air/i.test(n) ? 'Lido' : 'Swimming pool', /lido|outdoor|open[- ]air/i.test(n) ? { summer: true } : {});
  if (t.tourism === 'theme_park') return k('Family park', { summer: true });
  if (t.tourism === 'aquarium') return { kind: 'tiere', what: 'Aquarium' };
  if (t.zoo === 'petting_zoo' && t.tourism !== 'zoo') return { kind: 'tiere', what: 'Petting farm' };
  if (t.amenity === 'planetarium') return k('Planetarium');
  if (t.railway === 'miniature') return k('Miniature railway', { summer: true });
  if (TRAIL.test(n) && !t.amenity && (!t.highway || /^(path|footway|track)$/.test(t.highway))) return k('Family trail');
  return null;
}

/** Ausflugsziel → { kind, what, summer } oder null. Die Arten heißen wie in public/genuss-core.js. */
export function placeKind(t = {}) {
  if (!t.name || KETTE(t) || t.shop || /^(private|no)$/.test(t.access || '') || ZU.test(t.opening_hours || '') || t.disused === 'yes' || PARK_ZU.test(t.name)) return null;
  if (/^(restaurant|cafe|fast_food|bar|pub)$/.test(t.amenity || '')) return null;
  const kids = kidsKind(t);
  if (kids) return kids;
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
  if (t.tourism === 'museum') return { kind: 'museum', what: 'Museum', ...(KIDS_MUSEUM.test(t.name) && !noKids('Museum', t.name) ? { kids: true } : {}) };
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

// Großbritannien: OpenStreetMap-Einträge mit englischen Namen einordnen. Die Muster in ausflug.js und orte.js sind auf deutsche
// und niederländische Namen gebaut. Alles hier gilt nur für Orte, die in Großbritannien liegen (inGb), damit sich
// auf dem Festland nichts ändert. Die Bezeichnungen (`was`) sind dieselben wie in public/kinder-core.js.

const PFLEGER = /national trust|english heritage|cadw|historic (environment )?scotland|royal palaces/i;
const HAUS = /^(manor|stately_home|palace|abbey|house|building|archaeological_site)$/;
const KEIN_MARKT = /flea|antique|craft|car boot|christmas|cattle|livestock|car park|supermarket|\b(?:tesco|asda|aldi|lidl)\b/i;
/** Flohmarkt, Viehmarkt, Supermarkt-Parkplatz: kein Wochenmarkt. */
export const keinMarktGb = (t) => t.amenity === 'marketplace' && KEIN_MARKT.test(t.name || '');

/** Ziele, die es so nur drüben gibt: Landsitze zum Besichtigen, Abteien, Steinkreise, bekannte Strände. */
export function zielGb(t = {}) {
  if (!t.name || t.shop || /^(restaurant|cafe|fast_food|bar|pub)$/.test(t.amenity || '')) return false;
  if (t.natural === 'beach') return Boolean(t.wikipedia || t.wikidata);
  const besuch = t.tourism === 'attraction' || PFLEGER.test(t.operator || '');
  return besuch && (HAUS.test(t.historic || '') || t.historic === 'ruins');
}

// Orte für Kinder. Gewöhnliche Spielplätze sind kein Ausflugsziel, nur besondere.
const PLATZ = /adventure|woodland play|pirate|diana, princess|castle play|natural play|nature play/i;
const WASSER = /splash|water play|paddling/i;
const DRINNEN = /indoor|soft ?play|play ?(barn|centre|center|house|world|zone)/i;
const BAD = /pool|baths?\b|lido|swim|aqua|leisure centre/i;
const KEIN_BAD = /club|school|academy|college|university|hotel|spa\b|health|fitness|private|former|third space|david lloyd|nuffield|virgin active|bannatyne|holiday|caravan|camp/i;
const NUR_BECKEN = /^(the )?((swimming|paddling|training|teaching|learner|outdoor|indoor|open[- ]air|main|small|big|large|kids?|children'?s|toddlers?|fun|heated) )*(pool|baths?)s?$/i;
const DRAUSSEN = /lido|outdoor|open[- ]air/i;
const BAHN = /rail(way|road)|line\b|express|engineer|train\b/i;
const KEINE_BAHN = /tunnel|bridge|turntable|\btrack|extension|closed|depot|shed|private|club|terminus|level/i;
const KEIN_PARK = /arcade|\baxe\b|escape|seasonal|winter wonderland|fair ?ground|fun ?fair|\bspy\b|climbing frame|\bvr\b|butlin|festival|recreation ground/i;
const PFAD = /barefoot|gruffalo|sculpture trail|fairy trail|pixie/i;
const KINDER_MUSEUM = /child|kids|toy|doll|teddy|railway|train|transport|science|discovery|natural history|dinosaur|fire|space|aviation|air museum|living|young|eureka|interactive|football|chocolate/i;
const KEIN_KINDER_MUSEUM = /curiosities|depot|workshop|ticket|firepower|exhibition space|chelsea space|military|army/i;
export const kinderMuseumGb = (n) => KINDER_MUSEUM.test(n) && !KEIN_KINDER_MUSEUM.test(n);

export function kinderZielGb(t) {
  const n = t.name || '';
  if (!n || t.shop || t.club || t.disused === 'yes' || /^(restaurant|cafe|fast_food|bar|pub|parking|kindergarten|school)$/.test(t.amenity || '')) return null;
  const k = (was, art = 'kinder') => ({ art, was });
  if (t.leisure === 'indoor_play' || (t.leisure === 'playground' && (t.indoor === 'yes' || DRINNEN.test(n)))) return k('Indoorspielplatz');
  if (t.leisure === 'playground') return WASSER.test(n) ? k('Wasserspielplatz') : PLATZ.test(n) ? k('Abenteuerspielplatz') : t.wikipedia ? k('Besonderer Spielplatz') : null;
  if (t.leisure === 'water_park') return NUR_BECKEN.test(n) || /wake|water ?sports?|subtropical|lodges|lagoon/i.test(n) ? null : k('Erlebnisbad');
  if (/^(sports_centre|swimming_pool)$/.test(t.leisure || '') && /swimming/.test(`${t.sport || ''}${t.leisure}`)) {
    return BAD.test(n) && !KEIN_BAD.test(n) && !NUR_BECKEN.test(n) ? k(DRAUSSEN.test(n) ? 'Freibad' : 'Schwimmbad') : null;
  }
  if (t.tourism === 'theme_park') return KEIN_PARK.test(n) ? null : k(/dino/i.test(n) ? 'Dinopark' : 'Freizeitpark');
  if (t.tourism === 'aquarium') return k('Aquarium', 'tiere');
  if (t.zoo === 'petting_zoo' && t.tourism !== 'zoo') return k('Streichelzoo', 'tiere');
  if (t.amenity === 'planetarium') return k('Planetarium');
  if (t.railway === 'miniature') return BAHN.test(n) && !KEINE_BAHN.test(n) ? k('Parkeisenbahn') : null;
  if (PFAD.test(n) && !/^ramp/i.test(n) && /\b(trail|walk)\b/i.test(n) && !t.amenity && (!t.highway || /^(path|footway|track)$/.test(t.highway))) return k(/barefoot/i.test(n) ? 'Barfußpfad' : 'Erlebnispfad');
  return null;
}

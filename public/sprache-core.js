// Sprachbefehle verstehen: aus erkanntem Text („Von Bochum nach Venlo“) wird ein Befehl.
// Reine Logik ohne Browser, damit sie sich testen lässt. Bedienung in sprache.js.

const ZAHLWOERTER = {
  zehn: 10, zwanzig: 20, dreißig: 30, dreissig: 30, vierzig: 40, fünfzig: 50, sechzig: 60, siebzig: 70,
  achtzig: 80, neunzig: 90, hundert: 100, einhundert: 100, zweihundert: 200, dreihundert: 300,
  vierhundert: 400, fünfhundert: 500, sechshundert: 600, siebenhundert: 700, achthundert: 800,
};

// Kleine Zahlen für den Verbrauch („fünf Komma sieben“).
const KLEINZAHLEN = {
  null: 0, ein: 1, eins: 1, eine: 1, zwei: 2, zwo: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9,
  zehn: 10, elf: 11, zwölf: 12, dreizehn: 13, vierzehn: 14, fünfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18,
  neunzehn: 19, zwanzig: 20,
};
export const VERBRAUCH_MIN = 2;
export const VERBRAUCH_MAX = 30;

/**
 * Verbrauch aus gesprochenem Text holen: „Verbrauch 5,7“ (nach normalisiere „verbrauch 5 7“),
 * „fünf Komma sieben Liter“, „5.7“, „6 Liter“. Fehlt das Komma („57“), ist 5,7 gemeint.
 * Liefert l/100 km mit einer Nachkommastelle oder null.
 */
export function verbrauchAus(text) {
  const t = String(text ?? '').toLowerCase()
    .replace(/(\d)\s*[.,]\s*(\d)/g, '$1 komma $2')
    .replace(/(\d)(l|liter)\b/g, '$1 $2');
  const w = t.split(/\s+/).filter(Boolean);
  const ganz = (x) => (/^\d+$/.test(x) ? Number(x) : KLEINZAHLEN[x] ?? null);
  const ziffer = (x) => (/^\d$/.test(x) ? Number(x) : (KLEINZAHLEN[x] ?? 99) <= 9 ? KLEINZAHLEN[x] : null);
  const i = w.findIndex((x) => ganz(x) != null && !(x === 'ein' || x === 'eine'));
  if (i < 0) return null;
  let v = ganz(w[i]);
  let komma = false;
  let j = i + 1;
  if (w[j] === 'komma' || w[j] === 'punkt') { komma = true; j += 1; }
  const nk = w[j] != null ? ziffer(w[j]) : null;
  if (nk != null && (komma || /^\d$/.test(w[j]))) v += nk / 10;
  else if (!komma && /^\d{2,3}$/.test(w[i]) && v > VERBRAUCH_MAX && v <= VERBRAUCH_MAX * 10) v /= 10;
  v = Math.round(v * 10) / 10;
  return v >= VERBRAUCH_MIN && v <= VERBRAUCH_MAX ? v : null;
}

const FELDER = { start: 'start', startort: 'start', ziel: 'end', zielort: 'end', reichweite: 'rangeKm', restreichweite: 'rangeKm' };

/** Erkannten Text vereinheitlichen: klein, ohne Satzzeichen, Füllwörter am Anfang weg. */
export function normalisiere(text) {
  let t = String(text ?? '').toLowerCase()
    .replace(/[.,!?;:„“"»«]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Höflichkeit und Füllwörter vorne abschneiden („bitte“, „okay“, „hey goldroute“ …)
  t = t.replace(/^((bitte|okay|ok|hey|hallo|äh|ähm|also|goldroute|gold route|tankplaner|tank planer)\s+)+/, '');
  t = t.replace(/\s+bitte$/, '');
  return t;
}

/** Ort aufräumen: „nach Venlo bitte“ → „Venlo“, Groß-/Kleinschreibung wie gesprochen gibt's nicht, also Wortanfänge groß. */
export function ortName(roh) {
  const t = String(roh ?? '')
    .replace(/^(der|die|das)\s+/, '')
    .replace(/\s+(fahren|planen|navigieren|bitte|route)$/g, '')
    .trim();
  if (!t) return '';
  return t.replace(/(^|[\s-])(\p{L})/gu, (m, vor, b) => vor + b.toUpperCase());
}

function zahl(w) {
  if (/^\d+$/.test(w)) return Number(w);
  return ZAHLWOERTER[w] ?? null;
}

const IST_HIER = /^(hier|mein(em)? standort|meinem ort|aktuelle(r|n)? (standort|position)|hier von)$/;

const MINUTEN = { fünfzehn: 15, dreißig: 30, fünfundvierzig: 45 };

/**
 * Ankunftszeit aus dem Satz holen: „ich will um 17 Uhr in Venlo sein“, „nach Venlo bis 17:30“, „nach Venlo, Ankunft 17 Uhr“.
 * Liefert { ankunft: '17:30', rest: 'nach venlo' } oder null. Erwartet normalisierten Text („17:30“ = „17 30“).
 */
export function ankunftAus(t) {
  if (/losfahren|abfahr|abfahrt|starten/.test(t)) return null;
  const m = t.match(/(?:^|\s)((?:spätestens\s+|ankunft(?:szeit)?\s+|ankommen\s+|da\s+sein\s+)*)(um\s+|bis\s+(?:um\s+)?|gegen\s+)?([\p{L}\d]+)(?:\s+uhr(?:\s+(\d{1,2}|fünfzehn|dreißig|fünfundvierzig)(?=\s|$))?|\s+(\d{2})(?:\s+uhr)?)(?=\s|$)/u);
  if (!m || !(m[1] || m[2])) return null;
  const h = zahl(m[3]) ?? KLEINZAHLEN[m[3]] ?? null;
  const min = m[4] ? MINUTEN[m[4]] ?? Number(m[4]) : Number(m[5] || 0);
  if (h == null || h > 24 || min > 59) return null;
  // „um 17 Uhr nach Venlo“ allein kann auch die Abfahrt meinen.
  const gemeint = m[1] || m[2].startsWith('bis') || /(^|\s)(sein|ankommen|ankunft|da)(\s|$)/.test(t);
  if (!gemeint) return null;
  const rest = `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim()
    .replace(/\s*(und\s+)?((ich\s+)?(will|möchte|muss)\s+)?(da\s+|dort\s+)?(sein|ankommen|ankunft)$/, '')
    .replace(/^(ich\s+)?(will|möchte|muss)\s+/, '')
    .replace(/^(in|im|bei|beim|am|an der|auf)\s+/, 'nach ');
  return { ankunft: `${String(h % 24).padStart(2, '0')}:${String(min).padStart(2, '0')}`, rest };
}

/**
 * Text → Befehl. Rückgabe:
 *  { typ: 'route', start?, ziel?, startHier?, reichweite?, ankunft?, planen } – Felder füllen, ggf. planen (ankunft: „17:30“)
 *  { typ: 'reichweite', km, getankt? } – nur Reichweite setzen (getankt: so angesagt)
 *  { typ: 'getankt', voll: true }   – voll getankt, Reichweite = voller Tank
 *  { typ: 'tanken' }                – Live-Fahrt: günstige Tankstelle suchen und anfahren
 *  { typ: 'planen' }                – Route planen
 *  { typ: 'fahrt' }                 – Live-Fahrt starten (plant vorher, falls nötig)
 *  { typ: 'probe' }                 – Probefahrt
 *  { typ: 'tauschen' }              – Start und Ziel tauschen
 *  { typ: 'leeren', feld? }         – alles oder ein Feld löschen (feld: start | end | rangeKm)
 *  { typ: 'beenden' }              – Live-Fahrt beenden
 *  { typ: 'ansagen', stufe }        – Ansagen normal | wichtig | aus
 *  { typ: 'preise' }                – Live-Fahrt: Preise prüfen
 *  { typ: 'ja', was? } / { typ: 'nein' } – Angebot in der Live-Fahrt annehmen (Hinfahren, Ausweichen) oder ablehnen
 *  { typ: 'nicht-bekommen' }        – Live-Fahrt: am Hof gab es nichts, andere Höfe suchen
 *  { typ: 'verbrauch', l }          – Verbrauch in l/100 km setzen (l: null = nur nennen bzw. fragen)
 *  { typ: 'hilfe' }                 – Beispiele zeigen
 *  { typ: 'unbekannt', text }
 */
export function verstehe(text) {
  let t = normalisiere(text);
  if (!t) return { typ: 'unbekannt', text: '' };

  if (/^(hilfe|was kann ich sagen|was kannst du|befehle)$/.test(t)) return { typ: 'hilfe' };

  // Verbrauch: „Verbrauch 5,7“, „mein Verbrauch ist 5,7 Liter“, „ich verbrauche 6 Liter“, „5,7 Liter auf 100 km“
  if (/(^|\s)(durchschnitts|sprit)?verbrauch(e|t)?(\s|$)|liter (auf|pro|je) (100|hundert)/.test(t)) {
    return { typ: 'verbrauch', l: verbrauchAus(t) };
  }

  // Löschen: „alles löschen“, „Ziel löschen“, „lösche den Start“
  let m = t.match(/^(?:lösche?|leere?|entferne?)\s+(?:das\s+|den\s+|die\s+)?(\w+)$/) || t.match(/^(?:das\s+|den\s+|die\s+)?(\w+)\s+(?:löschen|leeren|entfernen|weg)$/);
  if (m && FELDER[m[1]]) return { typ: 'leeren', feld: FELDER[m[1]] };
  if (/^(alles\s+)?(löschen|leeren|zurücksetzen|neu anfangen|von vorne)$|^(alles|eingaben)\s+(löschen|leeren|weg)$|^lösche alles$/.test(t)) return { typ: 'leeren' };

  if (/^(start und ziel\s+)?(tauschen|umdrehen|vertauschen)$|^(tausche|vertausche) start und ziel$|^rückweg$|^zurück nach hause$/.test(t)) return { typ: 'tauschen' };

  // E-Auto: „voll geladen“, „geladen, Reichweite 300“ und „laden“ sind dasselbe wie beim Tanken.
  t = t.replace(/^((?:ich\s+)?(?:habe\s+|hab\s+)?(?:voll\s*)?)(?:auf)?geladen(?=\s|$)/, '$1getankt')
    .replace(/^((?:jetzt\s+|ich\s+(?:will|möchte|muss)\s+(?:jetzt\s+)?)?)(?:auf|nach)?laden$/, '$1tanken')
    .replace(/^(?:(?:ladesäule|ladestation|schnelllader)\s+(?:suchen|finden)|wo kann ich laden)$/, 'tanken');
  if (/^andere (säule|ladesäule)$/.test(t)) return { typ: 'preise' };

  // Getankt: „voll getankt“, „ich habe getankt, Reichweite 600“, „getankt 600 Kilometer“
  const gt = t.match(/^(?:ich\s+)?(?:habe\s+|hab\s+)?(voll\s*)?getankt(?:\s+(?:und\s+|jetzt\s+)*(?:(?:rest)?reichweite\s+(?:ist\s+|von\s+)?|noch\s+)?(\w+)(?:\s*(?:kilometer|km))?(?:\s+(?:rest)?reichweite)?)?$/);
  if (gt) {
    const km = gt[2] != null ? zahl(gt[2]) : null;
    if (km != null) return { typ: 'reichweite', km, getankt: true };
    if (gt[2] == null) return { typ: 'getankt', voll: true };
  }

  // Tanken wollen: in der Live-Fahrt neue Preissuche und günstigste erreichbare Tankstelle anfahren.
  if (/^(jetzt\s+)?(tanken|nachtanken)$|^(ich\s+)?(will|möchte|muss|würde gern|würde gerne)\s+(jetzt\s+)?(nach)?tanken$|^(günstige\s+)?tankstelle\s+(suchen|finden)$|^wo kann ich (günstig\s+)?tanken$|^günstig tanken$/.test(t)) return { typ: 'tanken' };

  // Befehle für die laufende Live-Fahrt
  if (/^((die\s+)?(live[- ]?)?(fahrt|navigation|navi)\s+(beenden|stoppen|abbrechen|aus)|(beende|stoppe)\s+(die\s+)?(fahrt|navigation|navi)|beenden|stopp|stop|ende|angekommen)$/.test(t)) return { typ: 'beenden' };
  if (/^(ansagen\s+)?(stumm|ruhe|still)$|^ansagen\s+(aus|stumm)$|^(sei\s+)?(bitte\s+)?(still|ruhig)$|^keine ansagen$|^ton aus$/.test(t)) return { typ: 'ansagen', stufe: 'aus' };
  if (/^(nur\s+(das\s+)?wichtige?s?|weniger(\s+ansagen)?|(ansagen\s+)?leiser|weniger reden)$/.test(t)) return { typ: 'ansagen', stufe: 'wichtig' };
  if (/^(ansagen\s+(an|ein|normal|wieder an)|alle ansagen|(ansagen\s+)?lauter|mehr ansagen|ton an)$/.test(t)) return { typ: 'ansagen', stufe: 'normal' };
  if (/^(preise\s+(prüfen|aktualisieren|checken|neu laden)|aktuelle preise|neue preise|prüfe (die\s+)?preise)$/.test(t)) return { typ: 'preise' };
  // Pause gegen Müdigkeit: Rastplätze und kleine Cafés voraus zeigen.
  if (/^((eine\s+|ne\s+)?pause( machen| bitte)?|(ich\s+)?(brauche|will|möchte|muss)\s+(eine\s+|ne\s+|mal\s+(eine\s+|ne\s+)?)?pause( machen)?|(ich bin\s+)?(so\s+|sehr\s+|total\s+)?müde|kaffee(pause)?|(einen\s+)?kaffee trinken|wo gibt es (einen\s+)?kaffee|rast(platz)?|rast machen|pausenplatz( suchen)?)$/.test(t)) return { typ: 'pause' };
  // Am Hof: geschlossen, Betriebsferien, ausverkauft.
  if (/^((ich hab(e)?\s+)?((es|das|etwas|was)\s+)?nichts?\s+(alles\s+)?bekommen|((der\s+)?(hof(laden)?|laden|automat)\s+)?(hat\s+|ist\s+)?(zu|geschlossen|betriebsferien|ausverkauft|leer)|(einen\s+)?(anderen|anderer|nächsten?|nächster)\s+hof(laden)?(\s+(suchen|finden))?|andere höfe(\s+(suchen|zeigen))?)$/.test(t)) return { typ: 'nicht-bekommen' };
  if (/^(ausweichen|umfahren|ausweichroute( nehmen)?|stau umfahren)$/.test(t)) return { typ: 'ja', was: 'stau' };
  if (/^(ja|ja bitte|okay ja|hinfahren|da hin(fahren)?|dahin(fahren)?|fahr(e)? (da\s*)?hin|anfahren|nehmen|machen)$/.test(t)) return { typ: 'ja' };
  if (/^(nein|nein danke|route behalten|weiterfahren|ignorieren|nicht nötig)$/.test(t)) return { typ: 'nein' };

  if (/^probefahrt( starten| zeigen| ansehen)?$/.test(t)) return { typ: 'probe' };
  if (/^((live[- ]?)?fahrt|navigation|navi|live)\s+(starten|beginnen|los)$|^(starte|beginne)\s+(die\s+)?((live[- ]?)?fahrt|navigation)$|^(los geht's|los gehts|losfahren|los|abfahrt)$/.test(t)) return { typ: 'fahrt' };
  if (/^((die\s+)?route\s+)?(planen|berechnen|suchen|zeigen)$|^plane?\s+(die\s+)?route$|^(berechne|zeig|zeige)\s+(die\s+)?route$|^route$/.test(t)) return { typ: 'planen' };

  // Ankunftszeit irgendwo im Satz: herausnehmen, den Rest wie gewohnt verstehen.
  const an = ankunftAus(t);
  if (an) {
    if (!an.rest) return { typ: 'route', ankunft: an.ankunft, planen: false };
    const b = verstehe(an.rest);
    if (b.typ === 'route' || b.typ === 'reichweite') return { ...b, typ: 'route', ...(b.typ === 'reichweite' ? { reichweite: b.km, km: undefined, planen: false } : {}), ankunft: an.ankunft };
  }

  // Reichweite irgendwo im Satz: „Reichweite 180“, „noch 180 Kilometer“, „180 km Reichweite“
  let reichweite;
  const rw = t.match(/(?:rest)?reichweite\s+(?:ist\s+|noch\s+|von\s+)?(\w+)(?:\s*(?:kilometer|km))?/)
    || t.match(/(?:noch|habe noch|ich habe noch)\s+(\w+)\s*(?:kilometer|km)(?:\s+reichweite)?/)
    || t.match(/(\w+)\s*(?:kilometer|km)\s+(?:rest)?reichweite/);
  if (rw && zahl(rw[1]) != null) {
    reichweite = zahl(rw[1]);
    t = (t.slice(0, rw.index) + ' ' + t.slice(rw.index + rw[0].length)).replace(/\s+(und|mit)\s*$/, '').replace(/^\s*(und|mit)\s+/, '').replace(/\s+/g, ' ').trim();
    if (!t) return { typ: 'reichweite', km: reichweite };
  }

  const mitRw = (o) => (reichweite != null ? { ...o, reichweite } : o);
  const VERB = '(?:(?:plane?|zeig(?:e)?|berechne)\\s+(?:mir\\s+)?(?:die\\s+|eine\\s+)?route|route|fahrt|fahre?|fahren|navigiere?|navigation|navi|bring mich|wir fahren|ich (?:will|möchte|muss) (?:fahren\\s+)?)?\\s*';

  // „von X nach Y“ (auch „von X bis Y“, „X nach Y“ nach einem Verb)
  m = t.match(new RegExp(`^${VERB}von\\s+(.+?)\\s+(?:nach|bis(?:\\s+nach)?|zu|zum|zur)\\s+(.+)$`));
  if (m) {
    const s = m[1].trim();
    const hier = IST_HIER.test(s);
    return mitRw({ typ: 'route', ...(hier ? { startHier: true } : { start: ortName(s) }), ziel: ortName(m[2]), planen: true });
  }
  // „nach Y“ / „Route nach Y“ / „fahr nach Y“ / „nach Y von X“
  m = t.match(new RegExp(`^${VERB}(?:nach|zu|zum|zur|bis)\\s+(.+?)(?:\\s+von\\s+(.+))?$`));
  if (m) {
    const s = m[2]?.trim();
    if (s) return mitRw({ typ: 'route', ...(IST_HIER.test(s) ? { startHier: true } : { start: ortName(s) }), ziel: ortName(m[1]), planen: true });
    return mitRw({ typ: 'route', ziel: ortName(m[1]), planen: true });
  }
  // „Start Bochum“, „Start ist hier“, „Ziel ist Venlo“
  m = t.match(/^(start|startort|ziel|zielort)\s+(?:ist\s+|in\s+)?(.+)$/);
  if (m) {
    const feld = FELDER[m[1]];
    if (feld === 'start') return mitRw(IST_HIER.test(m[2]) ? { typ: 'route', startHier: true, planen: false } : { typ: 'route', start: ortName(m[2]), planen: false });
    return mitRw({ typ: 'route', ziel: ortName(m[2]), planen: false });
  }
  if (reichweite != null) return { typ: 'reichweite', km: reichweite };

  // Nur ein Ortsname („Venlo“): kurz, ohne Befehlswort → als Ziel nehmen, nicht gleich planen.
  if (t.split(' ').length <= 4 && !/\d{3,}/.test(t)) return { typ: 'route', ziel: ortName(t), planen: false };
  return { typ: 'unbekannt', text: t };
}

// Beim E-Auto heißt es laden statt tanken, und Preise gibt es nicht.
function bestaetigungElektro(b) {
  switch (b.typ) {
    case 'verbrauch': return b.l != null
      ? `Verbrauch ${String(b.l).replace('.', ',')} Kilowattstunden auf 100 Kilometer.`
      : 'Wie hoch ist der Verbrauch? Sag z. B. „Verbrauch 18,5“.';
    case 'reichweite': return `${b.getankt ? 'Geladen. ' : ''}Restreichweite ${b.km} Kilometer.`;
    case 'getankt': return 'Voll geladen. Ich rechne mit vollem Akku.';
    case 'tanken': return 'Ich suche einen Schnelllader.';
    case 'preise': return 'Ich suche eine andere Ladesäule.';
    default: return null;
  }
}

/** Kurze Bestätigung zum Vorlesen und Anzeigen. */
export function bestaetigung(b, { elektro = false } = {}) {
  const e = elektro && bestaetigungElektro(b);
  if (e) return e;
  switch (b.typ) {
    case 'route': {
      const teile = [];
      if (b.startHier) teile.push('ab deinem Standort');
      else if (b.start) teile.push(`von ${b.start}`);
      if (b.ziel) teile.push(`nach ${b.ziel}`);
      if (b.reichweite != null) teile.push(`mit ${b.reichweite} Kilometern Reichweite`);
      if (b.ankunft) teile.push(`mit Ankunft um ${b.ankunft.replace(/^0/, '').replace(':00', '').replace(':', ' Uhr ')}${b.ankunft.endsWith(':00') ? ' Uhr' : ''}`);
      return `${b.planen ? 'Ich plane die Route' : 'Eingetragen'} ${teile.join(' ')}.`.replace(/\s+\./, '.');
    }
    case 'verbrauch': return b.l != null
      ? `Verbrauch ${String(b.l).replace('.', ',')} Liter auf 100 Kilometer.`
      : 'Wie hoch ist der Verbrauch? Sag z. B. „Verbrauch 5,7“.';
    case 'reichweite': return `${b.getankt ? 'Getankt. ' : ''}Restreichweite ${b.km} Kilometer.`;
    case 'getankt': return 'Voll getankt. Ich rechne mit vollem Tank.';
    case 'tanken': return 'Ich suche eine günstige Tankstelle.';
    case 'beenden': return 'Fahrt beendet.';
    case 'ansagen': return { normal: 'Ansagen an.', wichtig: 'Nur noch Wichtiges.', aus: 'Ansagen aus.' }[b.stufe];
    case 'preise': return 'Ich prüfe die Preise.';
    case 'pause': return 'Ich suche dir einen Platz für eine Pause.';
    case 'nicht-bekommen': return 'Schade. Ich suche andere Höfe.';
    case 'ja': return b.was === 'stau' ? 'Ich weiche aus.' : 'Okay.';
    case 'nein': return 'Okay, nicht.';
    case 'planen': return 'Ich plane die Route.';
    case 'fahrt': return 'Live-Fahrt startet.';
    case 'probe': return 'Probefahrt startet.';
    case 'tauschen': return 'Start und Ziel getauscht.';
    case 'leeren': return b.feld ? `${{ start: 'Start', end: 'Ziel', rangeKm: 'Reichweite' }[b.feld]} gelöscht.` : 'Alles gelöscht.';
    default: return 'Das habe ich nicht verstanden.';
  }
}

/** Was tun, wenn die Spracherkennung einen Fehler meldet? Text mit Ausweg je Gerät. */
export function sprachFehlerText(fehler, art = 'andere', alsApp = false) {
  if (fehler === 'not-allowed' || fehler === 'service-not-allowed') {
    if (art === 'ios' && alsApp) return 'Als App vom Home-Bildschirm lässt das iPhone die Spracheingabe hier leider nicht zu. Tippe ins Feld und nutze das Mikrofon unten auf der Tastatur, oder öffne die Goldroute in Safari.';
    if (art === 'ios') return 'Das iPhone erlaubt das Mikrofon gerade nicht. Einstellungen › Apps › Safari › Mikrofon auf „Fragen“ oder „Erlauben“, und unter Einstellungen › Siri „Diktieren“ einschalten. Alternativ: ins Feld tippen und das Mikrofon der Tastatur nutzen.';
    if (art === 'android') return 'Das Mikrofon ist gesperrt. Tippe links neben der Adresse auf das Schloss › Berechtigungen › Mikrofon erlauben.';
    return 'Das Mikrofon ist gesperrt. Erlaube es in den Website-Einstellungen deines Browsers (Schloss neben der Adresse).';
  }
  if (fehler === 'no-speech') return 'Ich habe nichts gehört. Tippe noch einmal auf das Mikrofon und sprich gleich los.';
  if (fehler === 'audio-capture') return 'Kein Mikrofon gefunden.';
  if (fehler === 'network') return 'Die Spracherkennung braucht Internet. Gerade keine Verbindung?';
  if (fehler === 'language-not-supported') return 'Deutsch wird von der Spracherkennung dieses Browsers nicht unterstützt.';
  if (fehler === 'nicht-da') return 'Dieser Browser kann keine Spracheingabe. Tippe ins Feld und nutze das Mikrofon auf der Tastatur (iPhone und Android haben eins).';
  return 'Die Spracheingabe hat gerade nicht geklappt. Versuch es noch einmal.';
}

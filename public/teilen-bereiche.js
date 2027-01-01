// Bereiche der App, die einen eigenen Teilen-Link mit passendem Vorschaubild haben: /?zeige=hof
// `wunsch` = Eintrag in VORHABEN (start.js), der beim Öffnen des Links aufgeht. Bilder und Texte dazu: lib/vorschau.js.
export const BEREICHE = {
  tanken: { wunsch: 'tanken' },
  hof: { wunsch: 'hof' },
  markt: { wunsch: 'markt' },
  ausflug: { wunsch: 'ausflug' },
  kinder: { wunsch: 'kinder' },
  unterwegs: { wunsch: 'tanken' },
};

/** Reiter, aus dem heraus geteilt wird → Bereich im Link. */
const JE_REITER = { route: 'tanken', einkauf: 'hof', regional: 'hof', alarm: 'tanken' };

export const bereichAus = (search) => {
  const b = new URLSearchParams(search).get('zeige');
  return Object.hasOwn(BEREICHE, b ?? '') ? b : null;
};

/** Teilen-Adresse passend zum Reiter, der gerade offen ist. Sonst die reine Adresse mit dem Bild des Tages. */
export const teilenAdresse = (url, reiter) => (Object.hasOwn(JE_REITER, reiter ?? '') ? `${url}?zeige=${JE_REITER[reiter]}` : url);

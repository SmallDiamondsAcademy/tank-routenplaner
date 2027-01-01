// Kopfbild: englische Landschaft mit goldener Straße, Roadster, Cottage, See, Burg und Dampfzug. Vier gerechnete Fassungen je Tageszeit,
// jeweils hoch (Startseite am Handy) und breit (alles andere). Neue Bilder in einen neuen Ordner legen: Sie bleiben einen Monat im Browser.
export const light = (d = new Date()) => { const h = d.getHours(); return h < 5 || h >= 21 ? 'night' : h < 9 ? 'dawn' : h < 17 ? 'day' : 'dusk'; };
const ORDNER = '/england/img/v1';

/** `tall`: große Fassung für die Startseite. */
export const scene = ({ tall = false, at = light() } = {}) => `<picture class="scene">${tall ? `<source media="(max-width: 600px)" srcset="${ORDNER}/${at}-tall.webp">` : ''}<img src="${ORDNER}/${at}-wide.webp" alt="" fetchpriority="high"></picture>`;

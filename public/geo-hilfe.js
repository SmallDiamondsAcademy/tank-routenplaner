// Gemeinsame Hilfe für alle Standort-Knöpfe: Standort zuverlässig holen und bei Fehlern
// verständlich sagen, was zu tun ist (Safari auf iPhone und Mac verweigert oft still).

/** Welches Gerät? Nur für passende Hinweise, nichts wird gespeichert. */
export function geraet(ua = (typeof navigator !== 'undefined' ? navigator.userAgent : ''), touch = (typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0)) {
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  if (/Macintosh/.test(ua)) return 'mac';
  return 'andere';
}

/** Verständlicher Text zu einem Standortfehler, mit Weg zur passenden Einstellung. */
export function standortFehlerText(err, art = geraet()) {
  if (err?.code === 1) {
    if (art === 'ios') return 'Standort ist gesperrt. Auf dem iPhone: Einstellungen › Datenschutz & Sicherheit › Ortungsdienste einschalten, dort „Safari-Websites“ auf „Beim Verwenden“ stellen. Danach die Seite neu laden.';
    if (art === 'mac') return 'Standort ist gesperrt. Am Mac: Systemeinstellungen › Datenschutz & Sicherheit › Ortungsdienste, dort Safari erlauben. In Safari zusätzlich: Safari › Einstellungen › Websites › Standort › diese Seite auf „Erlauben“. Danach neu laden.';
    if (art === 'android') return 'Standort ist gesperrt. Tippe links neben der Adresse auf das Schloss › Berechtigungen › Standort erlauben. Danach neu laden.';
    return 'Standort ist gesperrt. Erlaube ihn in den Website-Einstellungen deines Browsers (Schloss neben der Adresse) und lade die Seite neu.';
  }
  if (err?.code === 3) return 'Der Standort kam nicht rechtzeitig. Geh kurz ans Fenster oder ins Freie und tippe noch einmal.';
  if (art === 'mac') return 'Dein Mac findet gerade keinen Standort. Ist WLAN eingeschaltet? Macs bestimmen den Ort über WLAN. Gib den Ort sonst bitte ein.';
  return 'Dein Standort ist gerade nicht zu bestimmen. Tippe gleich noch einmal oder gib den Ort ein.';
}

/**
 * Standort einmal holen. Erst schnell und ungenau (WLAN, letzter bekannter Ort), damit Safari am Mac
 * nicht ewig wartet. Klappt das nicht, ein zweiter Versuch mit GPS. Gesperrt (code 1) wird nicht wiederholt.
 */
export function holeStandort(geo = navigator.geolocation) {
  return new Promise((resolve, reject) => {
    if (!geo) { reject({ code: 2, message: 'keine Standortfunktion' }); return; }
    geo.getCurrentPosition(resolve, (err) => {
      if (err?.code === 1) { reject(err); return; }
      geo.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
    }, { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 });
  });
}

/**
 * Standort möglichst genau holen, etwa um eine Nadel zu setzen: zuerst frisch per GPS. Klappt das nicht,
 * die ungefähre Ortung; wie genau das Ergebnis ist, steht in coords.accuracy.
 */
export function holeStandortGenau(geo = navigator.geolocation) {
  return new Promise((resolve, reject) => {
    if (!geo) { reject({ code: 2, message: 'keine Standortfunktion' }); return; }
    geo.getCurrentPosition(resolve, (err) => {
      if (err?.code === 1) { reject(err); return; }
      geo.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 });
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });
}

// Zeitplaner: ruft alle 15 Minuten die Sammel- und Prüf-Endpunkte der App auf (Preis-Ampel, Preis-Alarm).
// Nötig, weil GitHub geplante Workflows oft stundenlang auslässt. Beide Endpunkte bremsen doppelte Läufe
// selbst, deshalb dürfen die GitHub-Workflows als Reserve weiterlaufen. Speichert nichts.

// Preis-Alarm nur tagsüber (6 bis 22 Uhr deutscher Zeit), die Ampel rund um die Uhr.
export function aufgaben(zeit) {
  const stunde = Number(new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', hourCycle: 'h23' })
    .formatToParts(zeit).find((p) => p.type === 'hour').value);
  return ['/api/ampel/sammeln', ...(stunde >= 6 && stunde <= 22 ? ['/api/alarm/pruefen'] : [])];
}

export default {
  async scheduled(event, env) {
    const pfade = aufgaben(new Date(event.scheduledTime));
    const ergebnisse = await Promise.allSettled(pfade.map(async (pfad) => {
      const res = await fetch(`${env.APP_URL}${pfad}`, { method: 'POST' });
      const text = await res.text();
      console.log(pfad, res.status, text.slice(0, 300));
      if (!res.ok) throw new Error(`${pfad}: ${res.status}`);
    }));
    const fehler = ergebnisse.filter((e) => e.status === 'rejected').map((e) => e.reason.message);
    if (fehler.length) throw new Error(fehler.join(', ')); // im Cloudflare-Dashboard als Fehler sichtbar
  },
};

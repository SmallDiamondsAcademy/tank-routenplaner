// Android-Handys: alles etwas größer zeigen (Schrift, Knöpfe, Abstände, Live-Fahrt).
// Chrome auf Android übergeht die Schriftgröße, die in den Handy-Einstellungen gewählt ist; hier zählt sie mit.
// Läuft im Kopf der Seite vor dem ersten Zeichnen, deshalb kein Modul.
(function () {
  var GRUND = 1.15; // so viel größer als bisher bei normaler Systemschrift
  var MIN_BREITE = 272; // schmaler darf die Seite rechnerisch nicht werden, sonst passt der Inhalt nicht

  /** Vergrößerung aus Systemschrift (1 = normal) und schmaler Bildschirmseite in px. */
  function faktor(schrift, seite) {
    var f = GRUND * Math.max(1, schrift || 1);
    return Math.max(1, Math.round(Math.min(f, seite / MIN_BREITE) * 100) / 100);
  }
  /** Nur Handys mit Chrome-Technik; Firefox vergrößert die Schrift selbst, Tablets haben Platz genug. */
  function gilt(ua) { return /Android/.test(ua) && /Mobile/.test(ua) && /Chrome\//.test(ua); }

  if (typeof document === 'undefined') { globalThis.goldrouteGroesse = { faktor: faktor, gilt: gilt }; return; }
  var meta = document.querySelector('meta[name="viewport"]');
  if (!meta || !gilt(navigator.userAgent)) return;

  function systemschrift() {
    var el = document.createElement('i');
    el.style.cssText = 'position:absolute;visibility:hidden;font-size:calc(100px * env(preferred-text-scale, 1))';
    document.documentElement.appendChild(el);
    var s = parseFloat(getComputedStyle(el).fontSize) / 100;
    el.remove();
    return s;
  }
  function setzen() {
    var f = faktor(systemschrift(), Math.min(screen.width, screen.height));
    // Ohne width rechnet der Browser: Breite = Bildschirm / Faktor, auch nach dem Drehen und im geteilten Bildschirm.
    var inhalt = 'initial-scale=' + f + ', minimum-scale=' + f + ', viewport-fit=cover';
    if (meta.content !== inhalt) meta.content = inhalt;
  }
  setzen();
  // Schriftgröße in den Einstellungen geändert, während die App offen war
  document.addEventListener('visibilitychange', function () { if (!document.hidden) setzen(); });
})();

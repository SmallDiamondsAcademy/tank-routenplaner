// Festkleider: Silvester (30. Dezember bis 1. Januar) in Mitternachtsblau und Gold, danach bis Ende Januar das Winterkleid
// in Frost und Tannenblau, tagsüber mit Wintermorgen, abends und nachts mit blauer Stunde.
// Läuft im Kopf der Seite vor dem ersten Zeichnen, damit nichts umspringt, deshalb kein Modul.
(function () {
  /** 30. Dezember bis 1. Januar, jedes Jahr wieder. */
  function istSilvesterzeit(d) {
    return d.getMonth() === 11 ? d.getDate() >= 30 : d.getMonth() === 0 && d.getDate() === 1;
  }
  /** 2. bis 31. Januar, jedes Jahr wieder. */
  function istJanuarzeit(d) { return d.getMonth() === 0 && d.getDate() >= 2; }
  /** Dunkel genug für das Abendbild: 17 bis 7 Uhr. */
  function istAbend(d) { return d.getHours() >= 17 || d.getHours() < 7; }
  globalThis.goldrouteFest = { istSilvesterzeit: istSilvesterzeit, istJanuarzeit: istJanuarzeit, istAbend: istAbend, anlegen: function () { return false; } };
  if (typeof document === 'undefined') return;

  var farben = [].map.call(document.querySelectorAll('meta[name="theme-color"]'), function (m) { return [m, m.content]; });
  /** Zieht das passende Kleid an oder aus, auch wenn die App offen bleibt. Antwort: Ist Silvesterzeit? */
  function anlegen() {
    var jetzt = new Date();
    var an = istSilvesterzeit(jetzt);
    var januar = istJanuarzeit(jetzt);
    document.documentElement.classList.toggle('silvester', an);
    document.documentElement.classList.toggle('januar', januar);
    document.documentElement.classList.toggle('abend', januar && istAbend(jetzt));
    farben.forEach(function (f) { f[0].content = an ? '#0b1030' : januar ? '#0d2733' : f[1]; });
    return an;
  }
  globalThis.goldrouteFest.anlegen = anlegen;
  anlegen();
})();

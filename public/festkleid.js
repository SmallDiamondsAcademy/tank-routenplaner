// Silvesterkleid: vom 30. Dezember bis 3. Januar trägt die Goldroute Mitternachtsblau und Gold.
// Läuft im Kopf der Seite vor dem ersten Zeichnen, damit nichts umspringt, deshalb kein Modul.
(function () {
  /** 30. Dezember bis 3. Januar, jedes Jahr wieder. */
  function istSilvesterzeit(d) {
    return d.getMonth() === 11 ? d.getDate() >= 30 : d.getMonth() === 0 && d.getDate() <= 3;
  }
  globalThis.goldrouteFest = { istSilvesterzeit: istSilvesterzeit, anlegen: function () { return false; } };
  if (typeof document === 'undefined') return;

  var farben = [].map.call(document.querySelectorAll('meta[name="theme-color"]'), function (m) { return [m, m.content]; });
  /** Zieht das Kleid an oder nach dem 3. Januar wieder aus, auch wenn die App offen bleibt. */
  function anlegen() {
    var an = istSilvesterzeit(new Date());
    document.documentElement.classList.toggle('silvester', an);
    farben.forEach(function (f) { f[0].content = an ? '#0b1030' : f[1]; });
    return an;
  }
  globalThis.goldrouteFest.anlegen = anlegen;
  anlegen();
})();

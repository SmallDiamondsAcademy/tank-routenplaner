// Infofenster auf allen Karten (Hofläden, Tankstellen, Staus) schließen, sobald man in die Karte tippt.
// Leaflet schließt sie nur bei einem sauberen Klick; am Handy verwackelt der Finger oft minimal (zählt dann
// als Verschieben) und das kleine × ist schwer zu treffen. Deshalb: jede Berührung der Karte außerhalb des
// Fensters, eines Markers oder eines Knopfes schließt es.
export function popupBeiTippenSchliessen(L = window.L) {
  if (!L?.Map || L.Map.__popupTippen) return;
  L.Map.__popupTippen = true;
  L.Map.addInitHook(function () {
    const map = this;
    map.getContainer().addEventListener('pointerdown', (e) => {
      if (e.target.closest?.('.leaflet-popup, .leaflet-marker-icon, .leaflet-control')) return;
      map.closePopup();
    }, { passive: true });
  });
}

popupBeiTippenSchliessen();

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { artAus, kachel, FELDER } from '../lib/orte.js';
import { onRequestGet as umkreis } from '../functions/api/hof-umkreis.js';

const json = (pfad) => JSON.parse(readFileSync(new URL(`../${pfad}`, import.meta.url), 'utf8'));
const zusatz = json('scripts/orte-zusatz.json');

test('von Hand ergänzte Erzeuger: gültig und in den Kartendaten enthalten', () => {
  assert.equal(new Set(zusatz.map(([id]) => id)).size, zusatz.length);
  for (const eintrag of zusatz) {
    const [id, lat, lon, tags] = eintrag;
    assert.match(id, /^zusatz-\d+$/);
    assert.ok(artAus(tags), `${tags.name} wird nicht als Erzeuger erkannt`);
    assert.ok(Object.keys(tags).every((k) => FELDER.includes(k)));
    assert.deepEqual(json(`public/orte/${kachel(lat, lon)}.json`).find(([x]) => x === id), eintrag);
  }
});

test('Küstensenf Wilhelmshaven erscheint in der Umkreissuche als Manufaktur mit Senf', async () => {
  const env = { ASSETS: { fetch: async (url) => Response.json(json(`public${new URL(url).pathname}`)) } };
  const body = await (await umkreis({ request: new Request('https://x/api/hof-umkreis?lat=53.53&lon=8.1&km=10'), env })).json();
  const h = body.hoflaeden.find((x) => x.id === 'osm-zusatz-1');
  assert.equal(h.art, 'manufaktur');
  assert.equal(h.adresse, 'Rheinstraße 31');
  assert.ok(h.telefon && h.email && h.website);
  assert.deepEqual(h.produkte, [{ id: 'senf', sicher: true }]);
});

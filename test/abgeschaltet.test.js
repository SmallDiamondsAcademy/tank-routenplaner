import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/england/[[path]].js';

test('Abgeschalteter Bereich: alte Adressen gibt es nicht mehr, alte Cookies verschwinden', () => {
  const r = onRequest();
  assert.equal(r.status, 404);
  assert.match(r.headers.get('set-cookie'), /gr_england=; Path=\/england; Max-Age=0/);
  assert.match(r.headers.get('set-cookie'), /gr_name=; Path=\/england; Max-Age=0/);
});

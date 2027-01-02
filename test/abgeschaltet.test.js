import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/england/[[path]].js';

test('Abgeschalteter Bereich: alte Adressen gibt es nicht mehr, alte Cookies verschwinden', async () => {
  const r = await onRequest();
  assert.equal(r.status, 404);
  assert.match(r.headers.get('set-cookie'), /gr_england=; Path=\/england; Max-Age=0/);
  assert.match(r.headers.get('set-cookie'), /gr_name=; Path=\/england; Max-Age=0/);
});
test('Abgeschalteter Bereich: wegräumen geht nur mit Code', async () => {
  const env = { ALARME: { list: () => assert.fail('darf nicht gelesen werden') } };
  const r = await onRequest({ env, request: new Request('https://x.test/england/', { method: 'DELETE', headers: { 'x-code': 'a'.repeat(20) } }) });
  assert.equal(r.status, 404);
});

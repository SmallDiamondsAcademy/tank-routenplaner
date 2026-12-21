import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import worker, { aufgaben } from '../zeitplan/index.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

test('Zeitplan: Alarm nur 6 bis 22 Uhr deutscher Zeit, Ampel immer', () => {
  assert.deepEqual(aufgaben(new Date('2026-12-21T04:45:00Z')), ['/api/ampel/sammeln']);
  assert.deepEqual(aufgaben(new Date('2026-12-21T05:00:00Z')), ['/api/ampel/sammeln', '/api/alarm/pruefen']);
  assert.equal(aufgaben(new Date('2027-07-01T04:00:00Z')).length, 2, 'Sommerzeit');
});

test('Zeitplan: ein Ausfall verhindert den anderen Aufruf nicht und wird gemeldet', async () => {
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push([init.method, url]); return new Response('{}', { status: url.includes('ampel') ? 503 : 200 }); };
  const lauf = worker.scheduled({ scheduledTime: Date.parse('2026-12-21T12:00:00Z') }, { APP_URL: 'https://x' });
  await assert.rejects(lauf, /ampel\/sammeln: 503/);
  assert.deepEqual(calls, [['POST', 'https://x/api/ampel/sammeln'], ['POST', 'https://x/api/alarm/pruefen']]);
});

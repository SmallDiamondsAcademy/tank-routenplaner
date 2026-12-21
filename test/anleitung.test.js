import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verstehe } from '../public/sprache-core.js';

const html = readFileSync(new URL('../public/anleitung.html', import.meta.url), 'utf8');
const beispiele = [...html.matchAll(/<q\s+([^>]*)>([^<]+)<\/q>/g)].map(([, attrs, text]) => ({
  text,
  attr: Object.fromEntries([...attrs.matchAll(/data-(\w+)="([^"]*)"/g)].map(([, k, v]) => [k, v])),
}));

test('Anleitung enthält Sprachbefehle für Planer und Live-Fahrt', () => {
  assert.ok(beispiele.length >= 30, `nur ${beispiele.length} Beispiele`);
  assert.ok(html.includes('id="planer-befehle"') && html.includes('id="live-befehle"'));
});

test('jeder Sprachbefehl in der Anleitung wird so verstanden, wie beschrieben', () => {
  for (const { text, attr } of beispiele) {
    const b = verstehe(text);
    assert.equal(b.typ, attr.typ, `„${text}“`);
    if (attr.stufe) assert.equal(b.stufe, attr.stufe, `„${text}“`);
    if (attr.feld) assert.equal(b.feld, attr.feld, `„${text}“`);
  }
});

test('Inhaltsverzeichnis zeigt nur auf vorhandene Abschnitte', () => {
  const ziele = [...html.matchAll(/<nav class="anl-inhalt"[\s\S]*?<\/nav>/g)][0][0].matchAll(/href="#([\w-]+)"/g);
  for (const [, id] of ziele) assert.ok(html.includes(`id="${id}"`), id);
});

test('keine Handelsketten in der Anleitung', () => {
  assert.doesNotMatch(html, /\b(aldi|lidl|netto|penny|norma|rewe|edeka|kaufland|albert heijn|jumbo)\b/i);
});

import { error } from '../../lib/http.js';
import { calendar } from '../../public/england/extras-core.js';

// Täglicher Kalendereintrag „Ten minutes for you“. Es wird nichts gespeichert, der Eintrag liegt danach nur im Kalender des Handys.
export function onRequestGet({ request }) {
  const text = calendar(new URL(request.url).searchParams.get('at'));
  return text ? new Response(text, { headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'inline; filename="ten-minutes.ics"' } }) : error('Not found', 404);
}

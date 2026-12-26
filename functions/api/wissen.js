import { wissen } from '../../lib/wissen.js';
import { json } from '../../lib/http.js';

// GET /api/wissen?wiki=de:Burg Blankenstein&wiki=de:Kemnader See → { texte: { "de:Burg Blankenstein": "…" } }
export async function onRequestGet({ request }) {
  return json(await wissen(new URL(request.url).searchParams.getAll('wiki')));
}

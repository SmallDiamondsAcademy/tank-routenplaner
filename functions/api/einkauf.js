import { EINKAUF_NL } from '../../lib/einkauf-nl.js';
import { json } from '../../lib/http.js';

export function onRequestGet() {
  return json(EINKAUF_NL, { maxAge: 3600 });
}

// Neuer Zugangscode für /england: gibt Code (für den Link, nie einchecken) und Prüfsumme (für lib/england-zugang.js) aus.
import { randomInt } from 'node:crypto';
import { pruefsumme } from '../lib/england-zugang.js';

const Z = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const code = Array.from({ length: 20 }, () => Z[randomInt(Z.length)]).join('');
console.log(`Code:       ${code}\nPrüfsumme:  ${await pruefsumme(code)}`);

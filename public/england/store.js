// Merkt sich Name, Auto und Überraschungen nur auf diesem Gerät.
const KEY = 'goldroute-england';
export function read() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }
export function write(teil) { const neu = { ...read(), ...teil }; try { localStorage.setItem(KEY, JSON.stringify(neu)); } catch { /* privates Fenster: dann nur für diesen Besuch */ } return neu; }
/** Neueste Überraschung zuerst, höchstens 40. */
export function keep(code, gift) {
  const gifts = read().gifts || [];
  const alt = gifts.find((x) => x.code === code);
  if (alt) return alt;
  const neu = { code, gift, at: new Date().toISOString().slice(0, 10), opened: false, seen: [] };
  write({ gifts: [neu, ...gifts].slice(0, 40) });
  return neu;
}
export function change(code, teil) { write({ gifts: (read().gifts || []).map((x) => (x.code === code ? { ...x, ...teil } : x)) }); }
export const cookie = (name) => new RegExp(`(?:^|; )${name}=([^;]*)`).exec(document.cookie)?.[1] || '';
/** Zugangscode des persönlichen Links, wie er zuletzt geöffnet wurde. */
export const accessCode = () => { let c = ''; try { c = localStorage.getItem('goldroute-england-code') || ''; } catch { /* privates Fenster */ } return c || cookie('gr_england'); };
/** Der Name reist im Cookie zum Manifest, damit ihn das Symbol auf dem Startbildschirm mitbringt. */
export const nameCookie = () => { const { name, from } = read(); if (name) document.cookie = `gr_name=${encodeURIComponent(from ? `${name}~${from}` : name)}; Path=/england; Max-Age=${365 * 86400}; Secure; SameSite=Lax`; };
/** Zugangscode aus der Adresszeile nehmen, damit er nicht auf Bildschirmfotos steht (er liegt im Cookie). */
export const cleanUrl = () => { const u = new URL(location.href); if (u.searchParams.has('k')) { if (!u.pathname.startsWith('/england/send')) try { localStorage.setItem('goldroute-england-code', u.searchParams.get('k')); } catch { /* dann nur aus dem Cookie */ } u.searchParams.delete('k'); history.replaceState(null, '', u.pathname + u.search + u.hash); } };

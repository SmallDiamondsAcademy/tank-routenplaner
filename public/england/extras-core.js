// Rechenteil und Texte für „Little extras“: ein Satz am Tag, zehn Minuten Pause, Spiele fürs Auto. Ohne DOM, damit testbar.
// Alles ist zunächst aus. Die Sätze für den Tag stehen nicht hier, sie liegen verschlüsselt in der Ablage (media.js, Name „lines“).
import { distKm } from './core.js';

// ---------- Ein Satz am Tag ----------
export const MAX_LINES = 60;
export const MAX_CHARS = 180;
/** Laufende Nummer des Tages in Großbritannien, egal wie das Gerät eingestellt ist. */
export const dayNo = (d = new Date()) => Date.parse(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(d)}T00:00:00Z`) / 86400000;
/** Inhalt der Ablage prüfen. → { ok, from, lines: [{ t, de }] } oder null. `ok` = vom Absender freigegeben, `from` = Tag des ersten Satzes. */
export function checkLines(x) {
  if (!Array.isArray(x?.lines)) return null;
  const lines = x.lines.slice(0, MAX_LINES).map((l) => ({ t: String(l?.t ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_CHARS), de: String(l?.de ?? '').slice(0, 300) })).filter((l) => l.t);
  return { ok: x.ok === true && lines.length > 0, from: Number.isInteger(x.from) ? x.from : 0, lines };
}
const rest = (n, m) => ((n % m) + m) % m;
/** Der Satz von heute, der Reihe nach und dann von vorn. Nicht freigegeben → '' */
export const lineOf = (l, d = new Date()) => (l?.ok ? l.lines[rest(dayNo(d) - l.from, l.lines.length)].t : '');
/** In wie vielen Tagen kommt Satz i wieder dran? 0 = heute */
export const daysUntil = (i, { from, lines }, d = new Date()) => rest(i - (dayNo(d) - from), lines.length);

// ---------- Ten minutes for you ----------
export const SPOTS = {
  home: { label: 'At home', icon: '🏡', ideas: ['Make a hot drink and do nothing else until it’s finished.', 'Put on three songs you love and lie on the floor.', 'Open a window, lean out and count five things you can hear.', 'Run warm water over your hands and take your time with a nice hand cream.', 'Read a few pages of something that isn’t useful at all.', 'Draw whatever you can see from your chair. It doesn’t have to be good.', 'Wrap yourself in a blanket and watch the sky change.'] },
  work: { label: 'At work', icon: '💼', ideas: ['Walk once round the building without your phone in your hand.', 'Stretch your arms up, roll your shoulders, and look far into the distance.', 'Find a window and watch what’s going on outside.', 'Eat something nice away from your screen.', 'Put one song on your headphones and close your eyes.', 'Write down three things that are already done today.', 'Fetch a glass of water the long way round.'] },
  out: { label: 'Out and about', icon: '🌿', ideas: ['Find a bench and just watch the world go by.', 'Walk slowly. Slower than that. Lovely.', 'Look up: roofs, trees, clouds. Nobody ever does.', 'Get yourself something warm to drink and sit down with it.', 'Take one photo of something small and beautiful.', 'Find the quietest spot you can see and stand there for a while.', 'Follow the nicest-looking path for five minutes, then come back.'] },
  car: { label: 'In the parked car', icon: '🚗', ideas: ['Put your seat back a little, close your eyes and listen to the quiet.', 'Play one favourite song from start to finish.', 'Get out and walk a few rounds of fresh air.', 'Roll your shoulders, shake out your hands, let your jaw go loose.', 'Have a snack and a drink before you go on.', 'Watch the clouds through the windscreen.', 'Stay for ten minutes. Wherever you’re going, it can wait that long.'] },
};
export const TIMES = { '': 'No reminder', '10:00': 'Morning', '15:00': 'Afternoon', '20:30': 'Evening' };
/** Zeit für die Erinnerung auf der Startseite? Ab der gewählten Uhrzeit drei Stunden lang, einmal am Tag. */
export function reminderDue({ on, at, done } = {}, d = new Date()) {
  if (!on || !at || !Object.hasOwn(TIMES, at) || done === dayNo(d)) return false;
  const [h, m] = at.split(':').map(Number);
  const n = d.getHours() * 60 + d.getMinutes() - (h * 60 + m);
  return n >= 0 && n < 180;
}
/** Kalendereintrag, täglich zur gewählten Ortszeit. → Text im Format iCalendar oder null */
export function calendar(at, now = new Date()) {
  if (!at || !Object.hasOwn(TIMES, at)) return null;
  const [h, m] = at.split(':');
  const ende = Number(h) * 60 + Number(m) + 10;
  const tag = new Date(dayNo(now) * 86400000).toISOString().slice(0, 10).replaceAll('-', '');
  const zwei = (n) => String(n).padStart(2, '0');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Goldroute//Ten minutes//EN', 'BEGIN:VEVENT', `UID:ten-minutes-${h}${m}@goldroute`, `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART:${tag}T${h}${m}00`, `DTEND:${tag}T${zwei(Math.floor(ende / 60))}${zwei(ende % 60)}00`, 'RRULE:FREQ=DAILY', 'SUMMARY:Ten minutes for you', 'DESCRIPTION:Only if it suits you today.', 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Ten minutes for you', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}
/** Ruhige Orte in der Nähe, der nächste zuerst, höchstens drei. */
export const quietSpots = (places, coord) => places.filter((p) => ['aussicht', 'wasser', 'natur', 'park'].includes(p.kind)).map((p) => ({ ...p, offKm: distKm(coord, [p.lng, p.lat]) })).filter((p) => p.offKm <= 12).sort((a, b) => a.offKm - b.offKm).slice(0, 3);

// ---------- Spiele fürs Auto ----------
export const BINGO = ['🐑 Sheep', '🐄 Cow', '🐎 Horse', '🚜 Tractor', '⛪ Church', '🌉 Bridge', '🚂 Train', '🏰 Castle', '🚐 Camper van', '🏍️ Motorbike', '🚒 Fire engine', '🛶 Canal boat', '🌈 Rainbow', '🐕 Dog in a car', '🟡 Yellow car', '🚩 Flag', '🎈 Balloon', '🌬️ Wind turbine', '🦆 Duck', '🐦 Bird on a wire', '🚲 Bicycle', '☎️ Red phone box', '📮 Red post box', '🏕️ Tent', '🌊 River', '👋 Someone waving', '🚌 Double-decker', '🌳 Lonely tree', '🏠 Thatched roof', '🚧 Road works'];
export const DECKS = {
  rather: { label: 'Would you rather', icon: '🤔', how: 'Read it out, then everyone has to choose. No “both”!', cards: ['Would you rather have a dragon the size of a cat, or a cat the size of a dragon?', 'Would you rather fly, or be invisible?', 'Would you rather live in a treehouse, or on a boat?', 'Would you rather only whisper for a day, or only sing?', 'Would you rather have breakfast for dinner, or dinner for breakfast?', 'Would you rather talk to animals, or speak every language?', 'Would you rather have a slide instead of stairs, or a swing in the kitchen?', 'Would you rather find a pirate map, or a magic key?', 'Would you rather have snow in summer, or sunshine all winter?', 'Would you rather ride a giraffe, or an ostrich?', 'Would you rather have hands for feet, or feet for hands?', 'Would you rather meet a friendly ghost, or a grumpy unicorn?', 'Would you rather spend a night in a castle, or in a toy shop?', 'Would you rather never brush your hair again, or never tie your shoes again?', 'Would you rather visit the moon, or the bottom of the sea?', 'Would you rather have jelly rain, or popcorn snow?'] },
  who: { label: 'What am I?', icon: '🕵️', how: 'One person looks at the card and keeps it secret. The others ask up to 20 questions. Only yes or no!', secret: true, cards: ['A penguin', 'A lighthouse', 'A pancake', 'A dinosaur', 'An umbrella', 'A hedgehog', 'The moon', 'A double-decker bus', 'A snowman', 'A teapot', 'An octopus', 'A trampoline', 'A knight', 'A sandwich', 'A piano', 'A bumblebee', 'A submarine', 'A scarecrow', 'A wizard', 'A sock'] },
  riddle: { label: 'Riddles', icon: '💡', how: 'Read it out. Give everyone time to think before you show the answer.', cards: [['What has hands but can’t clap?', 'A clock'], ['What gets wetter the more it dries?', 'A towel'], ['What has to be broken before you can use it?', 'An egg'], ['What goes up but never comes down?', 'Your age'], ['What has a neck but no head?', 'A bottle'], ['What is full of holes but still holds water?', 'A sponge'], ['What has one eye but can’t see?', 'A needle'], ['What can you catch but never throw?', 'A cold'], ['What has lots of teeth but never bites?', 'A comb'], ['What belongs to you, but other people use it more than you do?', 'Your name'], ['What can travel around the world and stay in one corner?', 'A stamp'], ['The more you take, the more you leave behind. What are they?', 'Footsteps'], ['What has keys but can’t open a single door?', 'A piano'], ['What gets bigger the more you take away?', 'A hole']] },
  story: { label: 'Tell a story', icon: '📖', how: 'Read the beginning. Then everyone adds one sentence in turn.', cards: ['One morning, the car started to talk, and the first thing it said was …', 'Under the last bridge lived a very small, very polite troll who …', 'A sheep decided that today it would go to the seaside, so …', 'In the glove box was a letter. It was 300 years old and it said …', 'Nobody knew why the castle smelled of pancakes, until …', 'The queen had lost her left shoe, and only one person could help …', 'At exactly three o’clock, all the signposts turned round and …', 'The duck put on its hat, cleared its throat and said …', 'Far up on the hill stood a door. Just a door. Behind it …', 'The map had a gold cross on it, right where we are now, and …'] },
};
/** Neu gemischt, ohne die Liste selbst zu ändern. */
export function shuffle(list, rng = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/** Volle Reihe in einem 4×4-Feld? `hit` = Nummern der gefundenen Felder */
export function bingo(hit) {
  const h = new Set(hit);
  const vier = [0, 1, 2, 3];
  return [...vier.map((r) => vier.map((c) => r * 4 + c)), ...vier.map((c) => vier.map((r) => r * 4 + c)), [0, 5, 10, 15], [3, 6, 9, 12]].some((l) => l.every((i) => h.has(i)));
}

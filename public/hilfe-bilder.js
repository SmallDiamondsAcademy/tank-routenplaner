// Bilder für „So geht’s“: kleine Landschaften mit goldener Straße, passend zur Startseite.
// Jedes Bild ist 320 × 160 groß. Hügel und Himmel färben sich im Winter über CSS um (einfuehrung.css).

const rund = (n) => Math.round(n * 10) / 10;

/** Goldene Straße durch die Punkte [x, y, Breite], vorne breit und hinten schmal, mit hellem Mittelstreifen. */
export function strasse(punkte) {
  const mitte = [];
  for (let i = 0; i < punkte.length - 1; i++) {
    const [a, b, c, d] = [punkte[i - 1] || punkte[i], punkte[i], punkte[i + 1], punkte[i + 2] || punkte[i + 1]];
    for (let s = 0; s < 8; s++) {
      const t = s / 8;
      mitte.push([0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)));
    }
  }
  mitte.push(punkte.at(-1));
  const seite = (p, i, r, anteil = 0.5) => {
    const [v, n] = [mitte[Math.max(0, i - 1)], mitte[Math.min(mitte.length - 1, i + 1)]];
    const l = Math.hypot(n[0] - v[0], n[1] - v[1]) || 1;
    return `${rund(p[0] - ((n[1] - v[1]) / l) * p[2] * anteil * r)} ${rund(p[1] + ((n[0] - v[0]) / l) * p[2] * anteil * r)}`;
  };
  const band = (von, bis, anteil) => {
    const teil = mitte.slice(von, bis + 1);
    const hin = teil.map((p, i) => seite(p, von + i, 1, anteil));
    const her = teil.map((p, i) => seite(p, von + i, -1, anteil)).reverse();
    return `M${[...hin, ...her].join('L')}z`;
  };
  let striche = '';
  for (let i = 1; i < mitte.length - 2; i += 4) striche += band(i, i + 2, 0.05);
  return `<path d="${band(0, mitte.length - 1, 0.62)}" fill="#8a5f16" opacity=".55"/><path d="${band(0, mitte.length - 1, 0.5)}" fill="url(#hb-strasse)"/><path d="${striche}" fill="#fff8df"/>`;
}

const baum = (x, y, h) => `<path class="hb-baum" d="M${x} ${y - h}l${rund(h * 0.3)} ${rund(h * 0.55)}h-${rund(h * 0.14)}l${rund(h * 0.2)} ${rund(h * 0.38)}h-${rund(h * 0.72)}l${rund(h * 0.2)}-${rund(h * 0.38)}h-${rund(h * 0.14)}z"/>`;
const busch = (x, y, r) => `<circle class="hb-baum" cx="${x}" cy="${y - r * 0.8}" r="${r}"/>`;
const WEGE = {
  rechts: [[34, 214, 62], [92, 160, 40], [112, 128, 25], [106, 108, 15], [150, 96, 9], [178, 88, 5], [170, 80, 3]],
  links: [[290, 214, 62], [230, 160, 40], [210, 128, 25], [214, 108, 15], [170, 96, 9], [142, 88, 5], [150, 80, 3]],
  quer: [[-12, 146, 26], [90, 140, 26], [220, 142, 26], [332, 136, 26]],
};

function landschaft({ weg = 'rechts', sonne = 236, baeume = '' } = {}) {
  return `<rect width="320" height="160" fill="url(#hb-himmel)"/><circle cx="${sonne}" cy="58" r="62" fill="url(#hb-glut)"/><circle cx="${sonne}" cy="58" r="13" fill="#fff6dc"/>
    <path class="hb-fern" d="M0 78c40-16 78-10 118-4s84-20 128-12 54 12 74 6v92H0z"/>
    <path class="hb-mittel" d="M0 96c50-18 110-14 160-10s110-16 160-6v80H0z"/>${[14, 30, 46, 284, 300, 314].map((x, i) => baum(x, 96 + (i % 2) * 3, 20 + (i * 7) % 9)).join('')}
    <path class="hb-nah" d="M0 128c60-16 120-12 180-8s100-8 140-4v44H0z"/>${strasse(WEGE[weg])}${baeume}`;
}

const schatten = (x, y, b) => `<ellipse cx="${x}" cy="${y}" rx="${b}" ry="${rund(b * 0.14)}" fill="#06120e" opacity=".32"/>`;
const fahne = (x, y, text, gold) => `<g transform="translate(${x} ${y})"><path d="M0 0v-24" stroke="${gold ? '#f6e7bf' : '#fffdf8'}" stroke-width="2"/><rect x="-24" y="-44" width="48" height="22" rx="6" fill="${gold ? 'url(#hb-gold)' : '#fffdf8'}"/><text x="0" y="-28.5" fill="${gold ? '#2a1f08' : '#5d5a52'}">${text}</text></g>`;
const auto = (x, y, farbe = 'url(#hb-gruen)', s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${schatten(44, 31, 48)}<path d="M2 26c-3-9 1-13 8-14l10-1C26 3 32 0 44 0s20 4 27 12c12 1 18 4 17 14z" fill="${farbe}"/><path d="M26 11c5-5 9-7 16-7v7zM46 4c8 0 13 3 18 7H46z" fill="#fff2cc"/><path d="M4 18h6M82 17h5" stroke="#f6e7bf" stroke-width="3"/><circle cx="21" cy="27" r="7.5" fill="#101614"/><circle cx="21" cy="27" r="3" fill="#d9c89c"/><circle cx="69" cy="27" r="7.5" fill="#101614"/><circle cx="69" cy="27" r="3" fill="#d9c89c"/></g>`;
const scheune = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${schatten(40, 60, 52)}<path d="M0 60V26L40 0l40 26v34z" fill="#8d4a34"/><path d="M40 0l40 26v34H40z" fill="#74392a"/><path d="M-6 28L40-4l46 32-5 5L40 5-1 33z" fill="#e9d9b2"/><path d="M27 60V34h26v26z" fill="#ffe7a6"/><path d="M27 34h26v26H27zM27 34l26 26M53 34L27 60" fill="none" stroke="#5c2c20" stroke-width="2.5"/><circle cx="40" cy="19" r="5" fill="#ffe7a6"/></g>`;
const handy = (x, y, inhalt) => `<g transform="translate(${x} ${y})">${schatten(38, 132, 50)}<rect width="76" height="134" rx="13" fill="#0c1512"/><rect x="4" y="4" width="68" height="126" rx="9.5" fill="#f3efe6"/>${inhalt}</g>`;
const haken = (x, y) => `<path d="M${x} ${y}l3.5 3.5 6.5-8" fill="none" stroke="#1d5a49" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;

const MOTIVE = {
  tanken: [{ weg: 'rechts', sonne: 90 }, `${fahne(100, 112, '1,71')}${fahne(160, 92, '1,66')}
    <g transform="translate(212 38)">${schatten(34, 104, 46)}<rect x="0" y="0" width="54" height="104" rx="9" fill="url(#hb-gruen)"/><rect x="8" y="10" width="38" height="28" rx="5" fill="#fff6dc"/><text x="27" y="29" fill="#143f33">1,57</text><path d="M12 50h30M12 59h30" stroke="#f6e7bf" stroke-width="2.5" opacity=".6"/><path d="M54 30h8a7 7 0 0 1 7 7v32a7 7 0 0 0 14 0V28L71 14" fill="none" stroke="#0c1512" stroke-width="5" stroke-linecap="round"/><path d="M71 14l14 14v10H75V24z" fill="url(#hb-gold)"/><rect x="-5" y="98" width="64" height="8" rx="3" fill="#0c1512"/></g>`],
  auto: [{ weg: 'quer', sonne: 80, baeume: baum(270, 126, 44) + busch(296, 126, 13) }, auto(96, 92, undefined, 1.45)],
  live: [{ weg: 'links', sonne: 70 }, `${handy(122, 14, `<rect x="4" y="4" width="68" height="126" rx="9.5" fill="#cfe0cd"/><path d="M26 130C24 96 56 92 50 62S30 44 34 30" fill="none" stroke="#fff" stroke-width="13"/><path d="M26 130C24 96 56 92 50 62S30 44 34 30" fill="none" stroke="#d9a93a" stroke-width="7"/><rect x="8" y="9" width="60" height="27" rx="7" fill="#143f33"/><path d="M17 29v-6a4 4 0 0 1 4-4h8M25 15l5 4-5 4" fill="none" stroke="#f6e7bf" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M39 19h22M39 26h14" stroke="#fffaf0" stroke-width="3.4" stroke-linecap="round"/><circle cx="43" cy="86" r="11" fill="#143f33" stroke="#fff" stroke-width="3"/><path d="M43 79l5 12-5-3-5 3z" fill="#f6e7bf"/>`)}
    <g transform="translate(76 104)">${schatten(0, 43, 14)}<path d="M0 0v42" stroke="#59645f" stroke-width="4"/><circle r="19" fill="#fffdf8" stroke="#c2402c" stroke-width="6"/><text y="5.5" style="font-size:15px" fill="#16191a">70</text></g>`],
  strecken: [{ weg: 'rechts', sonne: 76 }, `<g transform="translate(196 34)">${schatten(38, 82, 50)}<path d="M4 82V34L38 6l34 28v48z" fill="#fff6dc"/><path d="M38 6l34 28v48H38z" fill="#e9d9b2"/><path d="M-4 38L38 1l42 37-6 6L38 12 2 44z" fill="#8d4a34"/><rect x="29" y="54" width="18" height="28" rx="3" fill="#143f33"/><rect x="12" y="42" width="13" height="13" rx="2" fill="#f0b63c"/><rect x="51" y="42" width="13" height="13" rx="2" fill="#f0b63c"/></g>
    <g transform="translate(126 58)">${schatten(0, 47, 14)}<path d="M0 47C-9 28-22 18-22 0a22 22 0 0 1 44 0c0 18-13 28-22 47z" fill="url(#hb-gold)"/><circle r="14.5" fill="#fffdf8"/><path d="M0 9l-8-8a5 5 0 0 1 8-6 5 5 0 0 1 8 6z" fill="#c2402c"/></g>`],
  verkehr: [{ weg: 'quer', sonne: 60 }, `${auto(18, 112, '#b4523c', 0.85)}${auto(108, 112, '#e9dfc8', 0.85)}${auto(198, 112, undefined, 0.85)}
    <g transform="translate(150 22)"><path d="M0 46a16 16 0 0 1 4-31A25 25 0 0 1 52 8a19 19 0 0 1 13 38z" fill="#fffaf0"/><path d="M12 56l-5 13M30 56l-5 13M48 56l-5 13" stroke="#9fd0e6" stroke-width="4" stroke-linecap="round"/></g>
    <g transform="translate(246 28)"><path d="M28 0l28 50H0z" fill="#fffdf8" stroke="#c2402c" stroke-width="6" stroke-linejoin="round"/><path d="M28 19v14" stroke="#16191a" stroke-width="5" stroke-linecap="round"/><circle cx="28" cy="41" r="2.8" fill="#16191a"/></g>`],
  ampel: [{ weg: 'links', sonne: 100 }, `<g transform="translate(52 20)">${schatten(20, 122, 28)}<path d="M20 90v32" stroke="#59645f" stroke-width="7"/><rect width="40" height="96" rx="15" fill="#0f1a16"/><circle cx="20" cy="20" r="10" fill="#5d2a22"/><circle cx="20" cy="48" r="10" fill="#5c4a1e"/><circle cx="20" cy="76" r="17" fill="#58c08f" opacity=".35"/><circle cx="20" cy="76" r="10" fill="#6fe0a9"/></g>
    <g transform="translate(126 30)"><rect width="148" height="84" rx="13" fill="#fffdf8"/><path d="M14 28h120M14 48h120M14 68h120" stroke="#e5dccb" stroke-width="1.5"/><path d="M14 30c16-10 24 4 38 2s18-12 32 4 20 28 48 26" fill="none" stroke="#1d5a49" stroke-width="4" stroke-linecap="round"/><circle cx="132" cy="62" r="7" fill="url(#hb-gold)" stroke="#fffdf8" stroke-width="2.5"/></g>`],
  wichtig: [{ weg: 'rechts', sonne: 262 }, `<g transform="translate(104 24)">${schatten(76, 116, 84)}<path d="M26 84v32M126 84v32" stroke="#5c3b22" stroke-width="7"/><rect width="152" height="88" rx="13" fill="#fffdf8" stroke="url(#hb-gold)" stroke-width="4"/><circle cx="34" cy="38" r="19" fill="url(#hb-gold)"/><path d="M34 27v13" stroke="#2a1f08" stroke-width="5" stroke-linecap="round"/><circle cx="34" cy="48.500" r="3" fill="#2a1f08"/><path d="M66 28h66M66 44h48" stroke="#1d5a49" stroke-width="6" stroke-linecap="round"/><path d="M18 70h116" stroke="#e5dccb" stroke-width="4" stroke-linecap="round"/></g>`],
  alarm: [{ weg: 'rechts', sonne: 250 }, `<g transform="translate(66 18)">${schatten(42, 124, 44)}<path d="M42 0a7 7 0 0 1 7 7c17 4 25 18 25 36 0 27 5 36 14 44v9H-4v-9c9-8 14-17 14-44C10 25 18 11 35 7a7 7 0 0 1 7-7z" fill="url(#hb-gold)"/><path d="M42 14c-14 2-20 12-21 28" fill="none" stroke="#fff6dc" stroke-width="5" stroke-linecap="round" opacity=".8"/><path d="M29 102a13 13 0 0 0 26 0z" fill="#a87c32"/></g>
    <g transform="translate(168 48)"><rect width="122" height="52" rx="14" fill="#fffdf8"/><rect x="10" y="11" width="30" height="30" rx="8" fill="url(#hb-gruen)"/><path d="M19 34V21a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v13M17 34h16" stroke="#f6e7bf" stroke-width="2.4" fill="none"/><text x="80" y="25" fill="#16191a">Diesel</text><text x="80" y="41" fill="#1d5a49">1,55 €</text></g>`],
  holland: [{ weg: 'links', sonne: 250 }, `<g transform="translate(92 34)">${schatten(16, 100, 34)}<path d="M2 24h28l8 76H-6z" fill="#8d4a34"/><path d="M16 24h14l8 76H16z" fill="#74392a"/><path d="M-1 25a17 17 0 0 1 34 0z" fill="#143f33"/><rect x="10" y="78" width="13" height="22" rx="6" fill="#ffe7a6"/><g transform="translate(16 20) rotate(24)" fill="#fff6dc" stroke="#7b6a45" stroke-width="1.4"><path d="M-1 0v-50h12v42z"/><path d="M0-1h50v12H8z"/><path d="M1 0v50h-12V8z"/><path d="M0 1h-50v-12h42z"/></g><circle cx="16" cy="20" r="4.5" fill="#5c4a1e"/></g>
    ${[[18, 142, '#d5523a'], [38, 150, '#f0b63c'], [58, 143, '#d5523a'], [172, 150, '#f0b63c'], [150, 143, '#e58a9b'], [292, 134, '#d5523a'], [308, 142, '#f0b63c']].map(([x, y, f]) => `<path d="M${x} ${y}v12M${x} ${y + 9}q-7-1-8-7M${x} ${y + 9}q7-1 8-7" stroke="#bfe0a8" stroke-width="2" fill="none"/><path d="M${x - 6} ${y - 11}l4 4 2-5 2 5 4-4c2 8-1 13-6 13s-8-5-6-13z" fill="${f}"/>`).join('')}`],
  einkauf: [{ weg: 'links', sonne: 232 }, `${scheune(46, 42, 1.25)}
    <g transform="translate(178 100)">${schatten(34, 48, 40)}<circle cx="18" cy="10" r="11" fill="#d5523a"/><circle cx="37" cy="5" r="12" fill="#e9b949"/><circle cx="53" cy="11" r="10" fill="#7fae5a"/><path d="M10-12q3 12 10 20M14-14l8 18" stroke="#7fae5a" stroke-width="4" stroke-linecap="round"/><path d="M0 14h68l-8 34H8z" fill="#b98f45"/><path d="M2 22h64M5 33h58" stroke="#7d5c22" stroke-width="2.5"/><path d="M20 14v34M34 14v34M48 14v34" stroke="#7d5c22" stroke-width="2.5" opacity=".6"/></g>`],
  markt: [{ weg: 'quer', sonne: 60 }, `<g transform="translate(90 22)">${schatten(70, 118, 88)}<path d="M8 30v88M132 30v88" stroke="#7d5c22" stroke-width="6"/><path d="M0 0h140l10 34H-10z" fill="#fff6dc"/>${[0, 2, 4].map((i) => `<path d="M${i * 28} 0h28l${i * 4 - 6} 34h-32z" fill="#2c705c"/>`).join('')}${[0, 1, 2, 3, 4].map((i) => `<path d="M${-10 + i * 32} 34h32a16 13 0 0 1-32 0z" fill="${i % 2 ? '#fff6dc' : '#22594a'}"/>`).join('')}
    ${['#d5523a', '#f0b63c', '#7fae5a', '#e0813a'].map((f, i) => `${[0, 1, 2].map((k) => `<circle cx="${20 + i * 32 + k * 9}" cy="${76 - (k % 2) * 6}" r="6.5" fill="${f}"/>`).join('')}`).join('')}<rect x="2" y="79" width="136" height="38" rx="4" fill="#b98f45"/><path d="M2 91h136M2 104h136M36 79v38M70 79v38M104 79v38" stroke="#7d5c22" stroke-width="2" opacity=".6"/></g>`],
  hoftour: [{ weg: 'rechts', sonne: 260 }, `${[[44, 78, 1], [118, 58, 2], [186, 40, 3]].map(([x, y, n]) => `<g transform="translate(${x} ${y})">${schatten(0, 41, 12)}<path d="M0 41C-8 25-19 16-19 0a19 19 0 0 1 38 0c0 16-11 25-19 41z" fill="url(#hb-gold)"/><circle r="12.5" fill="#fffdf8"/><text y="5.5" style="font-size:15px" fill="#143f33">${n}</text></g>`).join('')}
    <g transform="translate(216 48) rotate(5)"><rect width="74" height="96" rx="8" fill="#fffdf8"/><rect x="22" y="-6" width="30" height="13" rx="5" fill="#1d5a49"/>${[24, 45, 66].map((y, i) => `<rect x="10" y="${y - 7}" width="14" height="14" rx="4" fill="#e8eee8"/>${i < 2 ? haken(12, y) : ''}<path d="M32 ${y}h${30 - i * 5}" stroke="#a79f8f" stroke-width="4" stroke-linecap="round"/>`).join('')}</g>`],
  regional: [{ weg: 'quer', sonne: 60 }, `<g transform="translate(40 48)">${schatten(58, 86, 66)}<path d="M0 40L92 6a30 30 0 0 1 24 30v4z" fill="#ffe08a"/><path d="M0 40h116v42H0z" fill="#f0b63c"/><path d="M0 40h116" stroke="#fff3c4" stroke-width="3"/><circle cx="26" cy="62" r="8" fill="#c98f22"/><circle cx="62" cy="54" r="5" fill="#c98f22"/><circle cx="88" cy="66" r="9" fill="#c98f22"/><circle cx="54" cy="74" r="4" fill="#c98f22"/></g>
    <g transform="translate(180 52)">${schatten(26, 82, 32)}<rect x="0" y="12" width="52" height="70" rx="11" fill="#d98a1f"/><rect x="5" y="18" width="8" height="54" rx="4" fill="#ffd98a" opacity=".8"/><rect x="3" y="0" width="46" height="15" rx="4" fill="#1d5a49"/><rect x="8" y="34" width="36" height="28" rx="4" fill="#fffdf8"/><path d="M26 39l8 4.6v9L26 57l-8-4.4v-9z" fill="none" stroke="#b98f45" stroke-width="2.4"/></g>
    <g transform="translate(250 44)">${schatten(20, 90, 26)}${[0, 11, 22, 33].map((x, i) => `<path d="M${x} 90V${14 - (i % 2) * 7}c0-9 8-9 8 0V90z" fill="#f4efd6"/><path d="M${x} ${20 - (i % 2) * 7}c0-14 8-14 8 0l-4 6z" fill="#8bb06a"/>`).join('')}<path d="M-4 52h50v10H-4z" fill="#b4523c"/></g>`],
  genuss: [{ weg: 'rechts', sonne: 74, baeume: `<path d="M196 150c14-18 74-24 124-14v24H190z" fill="#4f9bb0"/><path d="M226 144h34M262 151h30M244 156h20" stroke="#d6f0ee" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>` }, `<g transform="translate(172 24)"><path d="M-22 88c10-20 36-30 60-30s46 14 58 32z" class="hb-huegel"/><path d="M8 66V26h14v14h32V18h16v48z" fill="#cdb98c"/><path d="M54 18h16v48H54z" fill="#b49e6e"/><path d="M5 27l10-20 10 20zM51 19L62-6l11 25z" fill="#8d4a34"/><path d="M22 40v-5h6v5h6v-5h6v5h6v-5h8v5z" fill="#cdb98c"/><path d="M33 66V54a6 6 0 0 1 12 0v12z" fill="#5c4a1e"/><path d="M13 36v8M61 30v8M61 48v6" stroke="#5c4a1e" stroke-width="4"/></g>${busch(282, 126, 13)}${baum(306, 128, 40)}`],
  ueberraschung: [{ weg: 'quer', sonne: 160 }, `<circle cx="160" cy="66" r="72" fill="url(#hb-glut)"/>${[[62, 60, 0.3], [128, 20, 0.44], [214, 56, 0.3]].map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})">${schatten(120, 212, 100)}<rect x="38" y="104" width="164" height="108" rx="8" fill="url(#hb-gruen)"/><rect x="106" y="104" width="28" height="108" fill="url(#hb-gold)"/><rect x="28" y="76" width="184" height="36" rx="8" fill="#3f957b"/><rect x="104" y="76" width="32" height="36" fill="url(#hb-gold)"/><path d="M118 76C92 78 58 66 62 42s44-16 58 32c14-48 54-56 58-32s-30 36-56 34z" fill="url(#hb-gold)"/></g>`).join('')}`],
  reise: [{ weg: 'links', sonne: 236 }, `<g transform="translate(70 30)">${schatten(56, 112, 64)}<path d="M38 20V8a8 8 0 0 1 8-8h20a8 8 0 0 1 8 8v12" fill="none" stroke="#a87c32" stroke-width="6"/><rect y="18" width="112" height="90" rx="13" fill="url(#hb-gruen)"/><path d="M0 46h112" stroke="#143f33" stroke-width="3"/><path d="M22 18v90M90 18v90" stroke="url(#hb-gold)" stroke-width="7"/><rect x="47" y="39" width="18" height="15" rx="4" fill="url(#hb-gold)"/></g>
    <g transform="translate(206 40) rotate(4)"><rect width="84" height="84" rx="9" fill="#fffdf8"/><path d="M0 22V9a9 9 0 0 1 9-9h66a9 9 0 0 1 9 9v13z" fill="#c2402c"/>${[0, 1, 2].map((y) => [0, 1, 2].map((x) => `<rect x="${11 + x * 22}" y="${30 + y * 17}" width="16" height="12" rx="3" fill="${x + y === 2 ? '#e3c583' : '#e8eee8'}"/>`).join('')).join('')}</g>`],
  kinder: [{ weg: 'rechts', sonne: 70, baeume: baum(300, 128, 40) }, `<g transform="translate(196 34)">${schatten(40, 92, 62)}<path d="M4 92L26 20h8l22 72h-8L30 34 12 92z" fill="#7d5c22"/><path d="M30 22h54v6H30z" fill="#8d4a34"/><path d="M30 28h7v14h-7z" fill="#5c4a1e"/><path d="M48 28v38M66 28v38" stroke="#f6e7bf" stroke-width="2.5"/><rect x="44" y="64" width="26" height="7" rx="3" fill="url(#hb-gold)"/><path d="M76 92L84 22h7l8 70h-8L88 48 84 92z" fill="#7d5c22"/></g>
    ${[[66, 44, '#c2402c'], [98, 30, '#e3b23f'], [128, 48, '#3f957b']].map(([x, y, f]) => `<path d="M${x} ${y + 19}Q${x + (98 - x) * 0.3} ${y + 46} 98 112" fill="none" stroke="#fffdf8" stroke-width="1.6"/><ellipse cx="${x}" cy="${y}" rx="15" ry="18" fill="${f}"/><ellipse cx="${x - 5}" cy="${y - 7}" rx="3.500" ry="5" fill="#fff" opacity=".55"/>`).join('')}`],
  verschenken: [{ weg: 'links', sonne: 236 }, `<g transform="translate(66 8) scale(.66)">${schatten(120, 212, 100)}<rect x="38" y="104" width="164" height="108" rx="8" fill="url(#hb-gruen)"/><rect x="106" y="104" width="28" height="108" fill="url(#hb-gold)"/><rect x="28" y="76" width="184" height="36" rx="8" fill="#3f957b"/><rect x="104" y="76" width="32" height="36" fill="url(#hb-gold)"/><path d="M118 76C92 78 58 66 62 42s44-16 58 32c14-48 54-56 58-32s-30 36-56 34z" fill="url(#hb-gold)"/><path d="M114 70C96 66 76 58 78 47s24-6 36 23zM126 70c18-4 38-12 36-23s-24-6-36 23z" fill="#8a6a2a" opacity=".55"/><rect x="108" y="62" width="24" height="20" rx="7" fill="url(#hb-gold)"/></g>`],
  ersparnis: [{ weg: 'rechts', sonne: 80 }, [[150, 3], [198, 5], [246, 8]].map(([x, n]) => `${schatten(x, 148, 26)}${Array.from({ length: n }, (_, i) => `<path d="M${x - 21} ${138 - i * 11}v7a21 6 0 0 0 42 0v-7z" fill="#a87c32"/><ellipse cx="${x}" cy="${138 - i * 11}" rx="21" ry="6" fill="url(#hb-gold)"/>`).join('')}`).join('') + '<circle cx="246" cy="34" r="17" fill="url(#hb-gold)" stroke="#a87c32" stroke-width="2.5"/><text x="246" y="41" style="font-size:20px" fill="#5c4212">€</text>'],
  wuensche: [{ weg: 'links', sonne: 90 }, `<circle cx="160" cy="70" r="70" fill="url(#hb-glut)"/><path d="M160 16l16.5 35 38.5 4.6-28.4 26.3 7.5 38L160 101l-34.1 18.9 7.5-38L105 55.600l38.500-4.600z" fill="url(#hb-gold)" stroke="#fff3c4" stroke-width="3" stroke-linejoin="round"/>${[[76, 48, 7], [246, 30, 9], [228, 98, 6], [92, 104, 5]].map(([x, y, r]) => `<path d="M${x} ${y - r}l${r * 0.3} ${r * 0.7} ${r * 0.7} ${r * 0.3}-${r * 0.7} ${r * 0.3}-${r * 0.3} ${r * 0.7}-${r * 0.3}-${r * 0.7}-${r * 0.7}-${r * 0.3} ${r * 0.7}-${r * 0.3}z" fill="#fff6dc"/>`).join('')}`],
  app: [{ weg: 'rechts', sonne: 70 }, handy(122, 14, `<rect x="4" y="4" width="68" height="126" rx="9.5" fill="#dfe9df"/>${[[13, 18], [32, 18], [51, 18], [13, 37], [51, 37], [13, 98], [32, 98], [51, 98]].map(([x, y]) => `<rect x="${x}" y="${y}" width="13" height="13" rx="4" fill="#b3c6b8"/>`).join('')}<rect x="16" y="42" width="44" height="44" rx="12" fill="url(#hb-gruen)" stroke="url(#hb-gold)" stroke-width="2.5"/><path d="M29 77V55a4 4 0 0 1 4-4h9a4 4 0 0 1 4 4v22M26 77h23M33 56h9v7h-9zM46 63h2a3 3 0 0 1 3 3v6a2 2 0 0 0 4 0V60l-4-4" fill="none" stroke="#f6e7bf" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`)],
  sicherung: [{ weg: 'links', sonne: 240 }, `<g transform="translate(74 34)">${schatten(52, 108, 60)}<path d="M12 98h16v10H12zM76 98h16v10H76z" fill="#0c1512"/><rect width="104" height="100" rx="13" fill="url(#hb-gruen)"/><rect x="10" y="10" width="84" height="80" rx="8" fill="none" stroke="#f6e7bf" stroke-width="2.5" opacity=".6"/><circle cx="52" cy="50" r="23" fill="url(#hb-gold)"/><circle cx="52" cy="50" r="13" fill="#143f33"/><path d="M52 22v14M52 64v14M24 50h14M66 50h14" stroke="#a87c32" stroke-width="5" stroke-linecap="round"/></g>`],
};

export const BILD_IDS = Object.keys(MOTIVE);

/** Farbverläufe, einmal für alle Bilder. */
export const VERLAEUFE = `<svg class="hb-verlaeufe" width="0" height="0" aria-hidden="true"><defs>
  <linearGradient id="hb-himmel" x1="0" y1="0" x2="0" y2="1"><stop class="hb-h1" offset="0"/><stop class="hb-h2" offset=".62"/></linearGradient>
  <radialGradient id="hb-glut"><stop offset="0" stop-color="#fff0c0" stop-opacity=".95"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>
  <linearGradient id="hb-strasse" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#e2ab2f"/><stop offset="1" stop-color="#f7dc86"/></linearGradient>
  <linearGradient id="hb-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e7bf"/><stop offset=".5" stop-color="#e3c583"/><stop offset="1" stop-color="#b98f45"/></linearGradient>
  <linearGradient id="hb-gruen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3f957b"/><stop offset="1" stop-color="#1b4a3c"/></linearGradient>
</defs></svg>`;

export function bild(id) {
  const [land, motiv] = MOTIVE[id];
  return `<svg class="hb" viewBox="0 0 320 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${landschaft(land)}${motiv}</svg>`;
}

// Kalenderansichten: Tag, 3 Tage, Woche, Monat, Liste
const ANSICHTEN = { tag: 1, dreitage: 3, woche: 7, monat: 0, liste: 0 };
const schmal = () => innerWidth < 700;
const MERKEN = 'termine-app:ansicht'; // nur Anzeige-Einstellungen, keine Termine
const wahl = Object.assign({ ansicht: 'woche', stunden: 'tag', filter: 'alle' }, JSON.parse(localStorage.getItem(MERKEN) || '{}'));
const merkeWahl = () => localStorage.setItem(MERKEN, JSON.stringify(wahl));
/** „Meine“ und „Alle“ haben je eine eigene Auswahl: „Alle“ liegt beim Skript (k.an), „Meine“ nur auf diesem Gerät, ohne lesbare Kalender-Adressen. */
const kurzform = id => { let h = 2166136261; for (const z of id) h = Math.imul(h ^ z.codePointAt(0), 16777619); return (h >>> 0).toString(36); };
const gewaehltIn = (k, filter) => { if (k.art === 'weg') return false; if (filter === 'alle') return k.an; const m = (wahl.meine || {})[kurzform(k.id)]; return m === undefined ? k.art === 'mein' : m; };
const sichtbar = k => gewaehltIn(k, wahl.filter);
const gezeigt = k => sichtbar(k) && !(k.ohne || []).includes(wahl.ansicht); // pro Kalender einstellbar, zum Beispiel nicht im Monat
let ein = null;      // { kalender, gruppen } vom Skript
let anker = heute(); // Tag, um den sich die Ansicht dreht
let alleGanztags = false;

/* ---------- Termine holen und behalten (nur im Speicher) ---------- */

const lager = new Map(); // 'JJJJ-MM' → { termine, ids, alt }
let stufe = 0, laeuft = 0;

const monateVon = (ab, bis) => { const r = []; for (let m = ab.slice(0, 7) + '-01'; m < bis; m = plusMonate(m, 1)) r.push(m.slice(0, 7)); return r; };
async function ladeMonat(monat, gilt = sichtbar) {
  const fach = lager.get(monat) || { termine: [], ids: new Set(), alt: false, holt: new Set() };
  lager.set(monat, fach);
  const ids = ein.kalender.filter(k => gilt(k) && !fach.holt.has(k.id) && (fach.alt || !fach.ids.has(k.id))).map(k => k.id);
  if (!ids.length) return;
  const meine = stufe, fuer = zugang;
  ids.forEach(i => fach.holt.add(i));
  laeuft++; zeigeArbeit();
  try {
    const r = await frage('termineHolen', [monat + '-01', plusMonate(monat + '-01', 1), ids]);
    if (meine !== stufe || fuer !== zugang) return;
    fach.termine = fach.termine.filter(t => !ids.includes(t.kal)).concat(r.termine);
    ids.forEach(i => fach.ids.add(i));
    if (fach.alt && ein.kalender.every(k => !gilt(k) || ids.includes(k.id))) { fach.alt = false; fach.ids = new Set(ids); } // andere Kalender neu holen, sobald sie gezeigt werden
    if (r.fehler.length && !$('meldung').textContent) melde('Nicht gelesen werden konnte: ' + r.fehler.map(i => kalenderMit(i).name).join(', '));
    zeichne();
  } catch (f) { if (meine === stufe && fuer === zugang) melde('Das hat nicht geklappt: ' + f.message, true); }
  finally { ids.forEach(i => fach.holt.delete(i)); laeuft--; zeigeArbeit(); }
}
async function lade() {
  if (!ein || !zugang) return;
  const [ab, bis] = zeitraum(), da = monateVon(ab, bis), meine = stufe;
  await Promise.all(da.map(m => ladeMonat(m)));
  if (meine !== stufe || !zugang) return;
  ladeMonat(plusMonate(da[da.length - 1] + '-01', 1).slice(0, 7)); // Nachbarn schon mal holen
  ladeMonat(plusMonate(da[0] + '-01', -1).slice(0, 7));
  ladeGeburtstage();
}
/** Nach einer Änderung: alles neu holen, bis dahin das Alte zeigen. */
function veraltet() {
  stufe++;
  const [ab, bis] = zeitraum(), nah = monateVon(ab, bis);
  [...lager.keys()].forEach(m => { if (nah.includes(m)) { lager.get(m).alt = true; lager.get(m).holt = new Set(); } else lager.delete(m); });
  return lade();
}
const zeigeArbeit = () => $('arbeit').classList.toggle('an', laeuft > 0);

/* ---------- Was ist zu sehen ---------- */

const kalenderMit = id => ein.kalender.find(k => k.id === id) || { id, name: 'Kalender', farbe: '#8e939c', art: 'lesen' };
/** Feste Zuordnung zuerst, sonst nach den Stichwörtern der Gruppe. 'keine' = ausdrücklich ohne Gruppe. */
function gruppeFuer(name, fest) {
  if (fest === 'keine') return null;
  const n = name.toLowerCase();
  return ein.gruppen.find(g => g.id === fest) || ein.gruppen.find(g => g.worte.some(w => n.includes(w.toLowerCase()))) || null;
}
/** Sichtbare Termine, verknüpfte nur einmal. */
function sammle(ab, bis, gilt = gezeigt) {
  const da = new Set(), fest = {}, je = new Map(), an = {};
  ein.kalender.forEach(k => { an[k.id] = gilt(k); });
  monateVon(ab, bis).forEach(m => (lager.get(m) || { termine: [] }).termine.forEach(t => {
    const nr = t.kal + '|' + t.ev;
    if (da.has(nr)) return;
    da.add(nr);
    if (t.key && t.gruppe) fest[t.key] = t.gruppe;
    if (!an[t.kal] || t.bisTag < ab || t.tag >= bis) return;
    const schon = t.key && je.get(t.key), rang = x => x.haupt ? 2 : kalenderMit(x.kal).art === 'mein' ? 1 : 0;
    if (!schon || rang(t) > rang(schon)) je.set(t.key || nr, t);
  }));
  return [...je.values()].map(t => {
    const k = kalenderMit(t.kal), g = gruppeFuer(t.name, fest[t.key] || t.gruppe);
    const dauer = t.ganz ? 1440 : tageDazwischen(t.tag, t.bisTag) * 1440 + minuten(t.bis) - minuten(t.von);
    return Object.assign({}, t, { name: t.name || '(ohne Namen)', k, g, farbe: g && wahl.filter !== 'alle' ? g.farbe : k.farbe, grat: !!(g && g.gratulieren), balken: t.ganz || dauer >= 1440 });
  }).sort((a, b) => (a.tag + (a.balken ? '' : a.von)).localeCompare(b.tag + (b.balken ? '' : b.von)) || b.bisTag.localeCompare(a.bisTag) || a.name.localeCompare(b.name));
}
/** Fläche in der Farbe der Gruppe (nur bei „Meine“, sonst des Kalenders), Streifen immer in der Farbe des Kalenders. */
function faerbe(b, t) { b.style.setProperty('--f', ton(t.farbe)); b.style.setProperty('--k', ton(t.k.farbe)); b.classList.toggle('pastell', !!pastell(t.farbe)); }
/** Ein Termin als Knopf. art: 'feld' (Stundenraster) oder 'balken' (ganztägig und Monat). */
function chip(t, art, zeit, eng) {
  const b = el('button', '', 'chip ' + art);
  b.type = 'button'; faerbe(b, t);
  b.append(el('span', (t.grat ? gratuliert(t) ? '✓ ' : '○ ' : '') + t.name, 'name'));
  if (art === 'balken' && zeit) b.prepend(el('span', zeit, 'uhr'));
  if (art === 'feld') {
    if (eng) b.classList.add('eng');
    b.append(el('span', zeit + (t.ort ? ' · ' + t.ort : ''), 'uhr'));
    const mehr = (t.kals || []).filter(k => k !== t.kal);
    if (mehr.length && !(schmal() && eng)) { const p = el('span', '', 'punkte'); mehr.forEach(k => { const i = el('i'); i.style.background = ton(kalenderMit(k).farbe); p.append(i); }); b.append(p); }
  }
  const ende = t.bis === '24:00' ? '00:00' : t.bis;
  const wann = schreibTag(t.tag, { weekday: 'long', day: 'numeric', month: 'long' }) + (t.ganz ? ', ganztägig' : ', ' + t.von + ' bis ' + ende);
  b.title = t.name + '\n' + (t.ganz ? 'Ganztägig' : t.von + '–' + ende) + '\n' + t.k.name + (t.g ? ' · ' + t.g.name : '');
  b.setAttribute('aria-label', t.name + ', ' + wann + ', ' + t.k.name + (t.g ? ', ' + t.g.name : '') + (t.grat ? gratuliert(t) ? ', gratuliert' : ', noch nicht gratuliert' : ''));
  if (t.bisTag < heute() || (t.bisTag === heute() && !t.ganz && minuten(t.bis) < jetzt())) b.classList.add('vorbei');
  b.onclick = e => { e.stopPropagation(); oeffneTermin(t); };
  machZiehbar(b, t, art);
  return b;
}

/* ---------- Balken auf Zeilen verteilen (Monat und ganztägig) ---------- */

function verteile(liste, tage) {
  const letzte = tage[tage.length - 1], zeilen = [];
  const teile = liste.filter(t => t.tag <= letzte && (t.balken ? t.bisTag : t.tag) >= tage[0]).map(t => {
    const von = Math.max(0, tageDazwischen(tage[0], t.tag)), bis = t.balken ? Math.min(tage.length - 1, tageDazwischen(tage[0], t.bisTag)) : von;
    return { t, von, bis };
  }).sort((a, b) => b.t.balken - a.t.balken || a.von - b.von || (b.bis - b.von) - (a.bis - a.von));
  teile.forEach(x => {
    let z = 0;
    for (;; z++) { const r = zeilen[z] = zeilen[z] || []; let frei = true; for (let i = x.von; i <= x.bis; i++) if (r[i]) frei = false; if (frei) break; }
    for (let i = x.von; i <= x.bis; i++) zeilen[z][i] = true;
    x.zeile = z;
  });
  return { teile, hoch: zeilen.length };
}
/** Setzt die Balken in ein Raster mit tage.length Spalten; was nicht passt, wird zu „+3“. */
function setzeBalken(feld, liste, tage, platz, ersteZeile, mehrTun, baue) {
  const { teile, hoch } = verteile(liste, tage), grenze = hoch > platz ? Math.max(0, platz - 1) : platz, weg = tage.map(() => 0);
  teile.forEach(x => {
    if (x.zeile >= grenze) { for (let i = x.von; i <= x.bis; i++) weg[i]++; return; }
    const c = baue(x.t);
    c.style.gridColumn = (x.von + 1) + ' / ' + (x.bis + 2); c.style.gridRow = String(ersteZeile + x.zeile);
    if (x.t.balken && x.t.tag < tage[0]) c.classList.add('davor');
    if (x.t.balken && x.t.bisTag > tage[tage.length - 1]) c.classList.add('danach');
    feld.append(c);
  });
  weg.forEach((n, i) => {
    if (!n) return;
    const b = el('button', '+' + n + (schmal() ? '' : ' mehr'), 'mehr'); b.type = 'button';
    b.setAttribute('aria-label', n + ' weitere Termine am ' + schreibTag(tage[i], { day: 'numeric', month: 'long' }));
    b.style.gridColumn = String(i + 1); b.style.gridRow = String(ersteZeile + grenze);
    b.onclick = e => { e.stopPropagation(); mehrTun(tage[i]); };
    feld.append(b);
  });
}

/* ---------- Tag, 3 Tage, Woche ---------- */

/** Überschneidungen nebeneinander stellen. */
function spalten(liste) {
  let gruppe = [], ende = -1;
  const fertig = () => { const n = Math.max(...gruppe.map(x => x.spalte)) + 1; gruppe.forEach(x => { x.von100 = x.spalte / n; x.breit = 1 / n; }); };
  liste.sort((a, b) => a.ab - b.ab || b.bis - a.bis).forEach(x => {
    if (x.ab >= ende && gruppe.length) { fertig(); gruppe = []; }
    const belegt = new Set(gruppe.filter(y => y.bis > x.ab).map(y => y.spalte));
    x.spalte = 0; while (belegt.has(x.spalte)) x.spalte++;
    gruppe.push(x); ende = Math.max(gruppe.length === 1 ? -1 : ende, x.bis);
  });
  if (gruppe.length) fertig();
  return liste;
}
function zeichneRaster(tage) {
  const b = $('buehne'), h = heute(), alles = sammle(tage[0], plusTage(tage[tage.length - 1], 1)), ab = wahl.stunden === 'alle' ? 0 : 6, stunden = 24 - ab;
  const raster = el('div', '', 'raster' + (tage.length > 1 ? ' viele' : ' tag')); raster.style.setProperty('--tage', tage.length); raster.style.setProperty('--stunden', stunden);
  const kopf = el('div', '', 'rkopf'), namen = el('div', '', 'rnamen');
  namen.append(el('span', 'KW ' + kalenderwoche(tage[0]), 'kw'));
  tage.forEach(t => {
    const k = el('button', '', 'tagname' + (t === h ? ' heute' : '')); k.type = 'button';
    k.append(el('span', schreibTag(t, { weekday: 'short' }).replace('.', '')), el('b', String(+t.slice(8))));
    k.setAttribute('aria-label', schreibTag(t, { dateStyle: 'full' }));
    k.onclick = () => zeigeAnsicht('tag', t); namen.append(k);
  });
  // Was vor 6 Uhr aufhört, steht mit Uhrzeit oben, damit es nie unsichtbar ist
  const frueh = t => !t.balken && ab && t.tag === t.bisTag && minuten(t.bis) <= ab * 60;
  const oben = alles.filter(t => t.balken || frueh(t)), ganz = el('div', '', 'ganz');
  const n = verteile(oben, tage).hoch, platz = alleGanztags ? 99 : 3;
  const links = el('div', '', 'links');
  if (n > 3) { const a = el('button', alleGanztags ? '▴' : '▾', 'rund'); a.type = 'button'; a.setAttribute('aria-label', alleGanztags ? 'Weniger ganztägige zeigen' : 'Alle ganztägigen zeigen'); a.onclick = () => { alleGanztags = !alleGanztags; zeichne(); }; links.append(a); }
  tage.forEach((t, i) => { const z = el('div', '', 'gzelle'); z.dataset.tag = t; z.style.gridColumn = String(i + 1); z.style.gridRow = '1 / -1'; z.onclick = () => oeffneNeu({ tag: t, ganztags: true }); ganz.append(z); });
  setzeBalken(ganz, oben, tage, platz, 1, () => { alleGanztags = true; zeichne(); }, t => chip(frueh(t) ? Object.assign({}, t, { name: t.von + ' ' + t.name }) : t, 'balken'));
  const zeile = el('div', '', 'rganz'); zeile.append(links, ganz);
  kopf.append(namen, zeile);

  const feld = el('div', '', 'rfeld'), uhren = el('div', '', 'uhren');
  for (let s = ab + 2; s < 24; s += 2) { const u = el('span', schmal() ? String(s) : zwei(s) + ':00'); u.style.top = 'calc(var(--h) * ' + (s - ab) + ')'; uhren.append(u); }
  feld.append(uhren);
  for (let s = 0; s < stunden; s++) { const l = el('i', '', 'linie' + (s % 2 ? ' zart' : '')); l.style.top = 'calc(var(--h) * ' + s + ')'; feld.append(l); } // jede Linie einzeln, damit nichts auseinanderläuft
  tage.forEach(t => {
    const sp = el('div', '', 'spalte' + (t === h ? ' heute' : '')), da = []; sp.dataset.tag = t;
    alles.filter(x => !x.balken && !frueh(x) && x.tag <= t && x.bisTag >= t).forEach(x => {
      const von = Math.max(x.tag < t ? 0 : minuten(x.von), ab * 60), bis = x.bisTag > t ? 1440 : minuten(x.bis);
      if (bis > von || x.tag === t) da.push({ t: x, ab: Math.min(von, 1410), bis: Math.max(bis, Math.min(von, 1410) + 30), echt: Math.max(bis, von) });
    });
    spalten(da).forEach(x => {
      const c = chip(x.t, 'feld', x.t.von + '–' + (x.t.bis === '24:00' ? '00:00' : x.t.bis), x.breit < 1);
      c.style.top = 'calc(var(--h) * ' + (x.ab / 60 - ab) + ')';
      c.style.height = 'calc(var(--h) * ' + (x.bis - x.ab) / 60 + ' - 2px)';
      c.style.left = x.von100 * 100 + '%'; c.style.width = 'calc(' + x.breit * 100 + '% - 2px)';
      sp.append(c);
    });
    sp.onclick = e => {
      const r = sp.getBoundingClientRect(), m = Math.min(1410, ab * 60 + Math.floor((e.clientY - r.top) / r.height * stunden * 2) * 30);
      oeffneNeu({ tag: t, von: alsUhr(m) });
    };
    if (t === h && jetzt() >= ab * 60) { const j = el('div', '', 'jetzt'); j.style.top = 'calc(var(--h) * ' + (jetzt() / 60 - ab) + ')'; sp.append(j); }
    feld.append(sp);
  });
  raster.append(kopf, feld);
  const roll = b.firstChild && b.firstChild.classList.contains('raster') ? b.scrollTop : null;
  b.replaceChildren(raster);
  passeHoehe();
  if (roll !== null) b.scrollTop = roll;
}
/** Die Stunden füllen genau den Bildschirm; erst wenn es zu eng würde, wird gescrollt. */
function passeHoehe() {
  const b = $('buehne'), r = b.querySelector('.raster');
  if (!r) return;
  const alle = wahl.stunden === 'alle', stunden = alle ? 24 : 18;
  r.style.setProperty('--h', Math.max(alle ? 18 : 26, Math.floor((b.clientHeight - r.firstChild.offsetHeight - 1) / stunden * 10) / 10) + 'px');
  r.querySelectorAll('.chip.feld').forEach(c => c.classList.toggle('kurz', c.offsetHeight < 36)); // zu niedrig für zwei Zeilen
}

/* ---------- Monat ---------- */

function zeichneMonat() {
  const b = $('buehne'), [ab, bis] = zeitraum(), h = heute(), alles = sammle(ab, bis), box = el('div', '', 'monatsansicht'), kopf = el('div', '', 'mkopf');
  TAGE.forEach(t => kopf.append(el('span', t)));
  box.append(kopf);
  b.replaceChildren(box);
  const wochen = tageDazwischen(ab, bis) / 7, hoch = Math.max(schmal() ? 74 : 84, (b.clientHeight - kopf.offsetHeight) / wochen), zeile = schmal() ? 19 : 23;
  const platz = Math.max(1, Math.floor((hoch - 35) / zeile));
  for (let w = ab; w < bis; w = plusTage(w, 7)) {
    const tage = TAGE.map((x, i) => plusTage(w, i)), r = el('div', '', 'mwoche');
    r.style.minHeight = Math.floor(hoch) + 'px';
    tage.forEach((t, i) => {
      const z = el('div', '', 'mzelle'), k = el('button', String(+t.slice(8)), 'mtag' + (t === h ? ' heute' : '') + (t.slice(0, 7) === anker.slice(0, 7) ? '' : ' fremd'));
      z.dataset.tag = t; z.style.left = i / 7 * 100 + '%'; k.style.gridColumn = String(i + 1);
      z.onclick = () => schmal() ? zeigeAnsicht('tag', t) : oeffneNeu({ tag: t });
      k.type = 'button'; k.setAttribute('aria-label', schreibTag(t, { dateStyle: 'full' })); k.onclick = () => zeigeAnsicht('tag', t);
      r.append(z, k);
    });
    setzeBalken(r, alles, tage, platz, 2, t => zeigeAnsicht('tag', t), t => chip(t, 'balken', t.balken ? '' : t.von));
    box.append(r);
  }
}

/* ---------- Liste ---------- */

function zeichneListe() {
  const [ab, bis] = zeitraum(), h = heute(), raus = [];
  const alles = sammle(ab, bis);
  for (let t = ab; t < bis; t = plusTage(t, 1)) {
    const da = alles.filter(x => x.tag === t || (t === ab && x.tag < t) || (x.balken && x.tag < t && x.bisTag >= t));
    if (!da.length) continue;
    const wort = t === h ? 'Heute, ' : t === plusTage(h, 1) ? 'Morgen, ' : '';
    raus.push(el('h3', wort + schreibTag(t, { weekday: 'long', day: 'numeric', month: 'long' }), 'tagkopf' + (t === h ? ' heute' : '')));
    da.forEach(x => {
      const b = el('button', '', 'termin'), z = el('div', '', 'zeit'), text = el('div', '', 'text');
      b.type = 'button'; faerbe(b, x);
      z.textContent = x.ganz ? 'ganztägig' : x.von + '–' + (x.bis === '24:00' ? '00:00' : x.bis);
      const wo = [x.k.name].concat((x.kals || []).filter(k => k !== x.kal).map(k => kalenderMit(k).name)).join(', ');
      text.append(el('div', x.name, 'titel'), el('div', wo + (x.g && wahl.filter !== 'alle' ? ' · ' + x.g.name : '') + (x.wem ? ' · von ' + x.wem : '') + (x.ort ? ' · ' + x.ort : ''), 'leise'));
      b.append(z, text); b.onclick = () => oeffneTermin(x);
      if (x.grat) { const r = el('div', '', 'mithaken'); r.append(b, hakenKnopf(x)); raus.push(r); } else raus.push(b);
    });
  }
  const box = el('div', '', 'terminliste');
  box.append(...(raus.length ? raus : [el('p', laeuft ? 'Termine werden geladen …' : 'Keine Termine in dieser Zeit.', 'leise')]));
  $('buehne').replaceChildren(box);
}

/* ---------- Blättern und Umschalten ---------- */

/** Erster Tag und der Tag nach dem letzten. */
function zeitraum() {
  if (wahl.ansicht === 'monat') { const ab = montag(anker.slice(0, 8) + '01'); return [ab, plusTage(montag(plusTage(plusMonate(anker, 1), -1)), 7)]; }
  if (wahl.ansicht === 'liste') return [anker, plusTage(anker, 28)];
  const ab = wahl.ansicht === 'woche' ? montag(anker) : anker;
  return [ab, plusTage(ab, ANSICHTEN[wahl.ansicht])];
}
function titel() {
  const [ab, nach] = zeitraum(), bis = plusTage(nach, -1), m = (t, art) => schreibTag(t, { month: art });
  if (schmal() && wahl.ansicht !== 'tag' && ab.slice(0, 7) === bis.slice(0, 7) || wahl.ansicht === 'monat') return m(wahl.ansicht === 'monat' ? anker : ab, 'long') + (schmal() && anker.slice(0, 4) === heute().slice(0, 4) ? '' : ' ' + anker.slice(0, 4));
  if (wahl.ansicht === 'tag') return schreibTag(ab, schmal() ? { day: 'numeric', month: 'long' } : { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  if (ab.slice(0, 7) === bis.slice(0, 7)) return m(ab, 'long') + ' ' + ab.slice(0, 4);
  return m(ab, 'short') + ' – ' + m(bis, 'short') + ' ' + bis.slice(0, 4);
}
function zeichne() {
  if (!ein || !zugang) return;
  if (zieht) { spaeterZeichnen = true; return; } // nicht unter dem Finger neu aufbauen
  const [ab, bis] = zeitraum(), tage = [];
  $('titel').textContent = titel();
  document.querySelectorAll('[data-filter]').forEach(x => x.setAttribute('aria-pressed', x.dataset.filter === wahl.filter));
  document.querySelectorAll('[data-ansicht]').forEach(x => x.setAttribute('aria-pressed', x.dataset.ansicht === wahl.ansicht));
  document.querySelectorAll('[data-stunden]').forEach(x => x.setAttribute('aria-pressed', x.dataset.stunden === wahl.stunden));
  if (wahl.ansicht === 'monat') zeichneMonat();
  else if (wahl.ansicht === 'liste') zeichneListe();
  else { for (let t = ab; t < bis; t = plusTage(t, 1)) tage.push(t); zeichneRaster(tage); }
  zeigeGratulieren();
}
function zeigeAnsicht(art, tag) {
  wahl.ansicht = art; if (tag) anker = tag;
  merkeWahl(); $('buehne').scrollTop = 0; zeichne(); zeigeMiniMonat(); lade();
}
function blaettere(n) {
  zeigeAnsicht(wahl.ansicht, wahl.ansicht === 'monat' ? plusMonate(anker, n) : plusTage(anker, n * (ANSICHTEN[wahl.ansicht] || 28)));
}
const zeigeMiniMonat = () => $('mini').replaceChildren(monatsFeld(anker, anker, t => { zeigeAnsicht(wahl.ansicht, t); if (!breit()) zeigeSeite(false); }));

$('zurueck').onclick = () => blaettere(-1);
$('vor').onclick = () => blaettere(1);
$('heute').onclick = $('heuteUnten').onclick = () => zeigeAnsicht(wahl.ansicht, heute());
document.querySelectorAll('[data-ansicht]').forEach(b => b.onclick = () => zeigeAnsicht(b.dataset.ansicht));
document.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => { if (!ein) return; wahl.filter = b.dataset.filter; merkeWahl(); zeigeKalender(); zeichne(); lade(); });
document.querySelectorAll('[data-stunden]').forEach(b => b.onclick = () => { wahl.stunden = b.dataset.stunden; merkeWahl(); zeichne(); });

// Wischen nach links oder rechts blättert
let wisch = null;
$('buehne').addEventListener('touchstart', e => { wisch = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
$('buehne').addEventListener('touchend', e => {
  if (!wisch) return;
  const x = e.changedTouches[0].clientX - wisch[0], y = e.changedTouches[0].clientY - wisch[1];
  wisch = null;
  if (Math.abs(x) > 60 && Math.abs(x) > Math.abs(y) * 2) blaettere(x < 0 ? 1 : -1);
}, { passive: true });

// Mac: Pfeil links und rechts blättert, hoch und runter scrollt (im Monat: blättert)
const frei = () => ein && zugang && !document.querySelector('dialog[open]') && $('schleier').hidden;
let letzteTaste = 0;
document.addEventListener('keydown', e => {
  if (!frei() || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  const b = $('buehne'), hoch = { ArrowUp: -1, ArrowDown: 1 }[e.key], seite = { ArrowLeft: -1, ArrowRight: 1 }[e.key] || (b.scrollHeight <= b.clientHeight + 2 && hoch);
  if (!seite && !hoch) return;
  e.preventDefault();
  if (!seite) b.scrollBy({ top: hoch * 80 });
  else if (Date.now() - letzteTaste > 150) { letzteTaste = Date.now(); blaettere(seite); } // gedrückt halten: nicht zu schnell
});

// Mausrad: seitlich blättert. Nach oben oder unten wird gescrollt, und wer am Rand weiterdreht, blättert auch.
const rad = { summe: 0, zuletzt: 0, geblaettert: 0, scrollt: false, ruhe: true };
$('buehne').addEventListener('wheel', e => {
  if (!frei() || zieht || e.ctrlKey) return; // ctrlKey = Zoomen mit zwei Fingern
  const b = $('buehne'), mal = e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? 400 : 1, jetztMs = Date.now(), pause = jetztMs - rad.zuletzt;
  const x = e.deltaX * mal, y = e.deltaY * mal, quer = Math.abs(x) > Math.abs(y), d = quer ? x : y;
  if (!d) return;
  rad.zuletzt = jetztMs;
  if (pause > 180) { rad.ruhe = true; rad.scrollt = false; }
  if (pause > 900 || Math.sign(d) !== Math.sign(rad.summe)) rad.summe = 0;
  if (!rad.ruhe) { // gerade geblättert: Nachrollen nicht noch einmal zählen
    if (jetztMs - rad.geblaettert < 700 || Math.abs(d) < 40) { e.preventDefault(); return; }
    rad.ruhe = true;
  }
  const passt = b.scrollHeight <= b.clientHeight + 2, rand = d > 0 ? b.scrollTop + b.clientHeight >= b.scrollHeight - 2 : b.scrollTop <= 1;
  if (!quer && !passt && !rand) { rad.scrollt = true; rad.summe = 0; return; }
  if (!quer && rad.scrollt) return; // erst am Rand angekommen: kurz loslassen, dann weiterdrehen
  e.preventDefault();
  rad.summe += d;
  if (Math.abs(rad.summe) < (quer ? 100 : passt ? 120 : 240)) return;
  const n = Math.sign(rad.summe);
  Object.assign(rad, { summe: 0, geblaettert: jetztMs, ruhe: false, scrollt: false });
  blaettere(n);
  if (!quer && n < 0) b.scrollTop = b.scrollHeight; // rückwärts geht es unten weiter
}, { passive: false });
let groesse = 0;
new ResizeObserver(() => { cancelAnimationFrame(groesse); groesse = requestAnimationFrame(zeichne); }).observe($('buehne'));
setInterval(() => { if (!document.hidden && !beschaeftigt) zeichne(); }, 6e4); // rote Linie wandert mit

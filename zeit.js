const $ = id => document.getElementById(id);
const el = (tag, text, klasse) => { const e = document.createElement(tag); if (text) e.textContent = text; if (klasse) e.className = klasse; return e; };

// Eigene Auswahl für Datum und Uhrzeit: immer Montag zuerst und 24 Stunden, egal wie das Gerät eingestellt ist.
const zwei = n => String(n).padStart(2, '0');
const alsTag = iso => new Date(iso + 'T12:00:00Z'), alsIso = d => d.toISOString().slice(0, 10);
const schreibTag = (iso, o) => alsTag(iso).toLocaleDateString('de-DE', Object.assign({ timeZone: 'UTC' }, o));

const plusTage = (iso, n) => alsIso(new Date(alsTag(iso).getTime() + n * 864e5));
const plusMonate = (iso, n) => alsIso(new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1 + n, 1, 12)));
const tageDazwischen = (a, b) => Math.round((alsTag(b) - alsTag(a)) / 864e5);
const montag = iso => plusTage(iso, -((alsTag(iso).getUTCDay() + 6) % 7));
const heute = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
const jetzt = () => { const [h, m] = new Date().toLocaleTimeString('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' }).split(':'); return h * 60 + +m; };
const minuten = t => t.split(':')[0] * 60 + +t.split(':')[1];
const alsUhr = m => zwei(Math.floor(m / 60)) + ':' + zwei(m % 60);
/** Kalenderwoche nach ISO: die Woche gehört zu dem Jahr, in dem ihr Donnerstag liegt. */
const kalenderwoche = iso => { const d = plusTage(montag(iso), 3); return 1 + Math.floor(tageDazwischen(d.slice(0, 4) + '-01-01', d) / 7); };
const TAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/** Kleiner Monat zum Antippen. zeig: ein Tag im Monat, gewaehlt: markierter Tag, tun(tag) beim Antippen. */
function monatsFeld(zeig, gewaehlt, tun) {
  const box = el('div');
  const baue = iso => {
    const erster = iso.slice(0, 8) + '01', kopf = el('div', '', 'kopf'), feld = el('div', '', 'tage');
    const blaettern = (n, zeichen, text) => {
      const b = el('button', zeichen, 'rund'); b.type = 'button'; b.setAttribute('aria-label', text);
      b.onclick = () => baue(plusMonate(erster, n)); return b;
    };
    kopf.append(blaettern(-1, '‹', 'Voriger Monat'), el('strong', schreibTag(erster, { month: 'long', year: 'numeric' })), blaettern(1, '›', 'Nächster Monat'));
    TAGE.forEach(t => feld.append(el('span', t)));
    for (let tag = erster; tag.slice(0, 7) === erster.slice(0, 7); tag = plusTage(tag, 1)) {
      const b = el('button', String(+tag.slice(8)), tag === heute() ? 'heute' : ''), wert = tag;
      b.type = 'button'; b.setAttribute('aria-pressed', wert === gewaehlt); b.setAttribute('aria-label', schreibTag(wert, { dateStyle: 'full' }));
      if (tag === erster) b.style.gridColumnStart = tageDazwischen(montag(tag), tag) + 1;
      b.onclick = () => tun(wert);
      feld.append(b);
    }
    box.replaceChildren(kopf, feld);
  };
  baue(zeig);
  return box;
}

/** Baut die Auswahl. start: { ganztags, tag, bisTag, von, bis }. lesen() gibt dasselbe zurück. */
function zeitWahl(start, gesperrt, beiTag) {
  const w = Object.assign({}, start, { von: start.von || '09:00', bis: start.bis || '10:00' });
  const box = el('div'), zeile = el('label', '', 'wahl an'), ganz = el('input'), tage = el('div', '', 'zwei'), monat = el('div', '', 'monat'), uhr = el('div', '', 'zwei'), knopf = {}, uhren = {};
  let offen = null, bereit = false;
  ganz.type = 'checkbox'; ganz.checked = w.ganztags; ganz.disabled = !!gesperrt; zeile.append(ganz, el('span', 'Ganztägig'));
  ganz.onchange = () => { w.ganztags = ganz.checked; uhr.hidden = ganz.checked; };
  uhr.hidden = !!w.ganztags; monat.hidden = true;
  const setzeTag = (id, iso) => {
    w[id] = iso;
    knopf[id].textContent = schreibTag(iso, { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
    knopf[id].setAttribute('aria-label', (id === 'tag' ? 'Von: ' : 'Bis: ') + schreibTag(iso, { dateStyle: 'full' }));
    if (id === 'tag' && beiTag && bereit) beiTag();
  };
  const zeigeMonat = id => {
    offen = id;
    monat.replaceChildren(monatsFeld(w[id], w[id], wert => {
      if (id === 'tag') { // Dauer behalten: das Ende wandert mit
        const dauer = tageDazwischen(w.tag, w.bisTag);
        setzeTag('tag', wert); setzeTag('bisTag', plusTage(wert, dauer));
      } else { setzeTag('bisTag', wert); if (wert < w.tag) setzeTag('tag', wert); }
      monat.hidden = true; knopf[id].focus();
    }));
    monat.hidden = false;
  };
  [['tag', 'Von'], ['bisTag', 'Bis']].forEach(([id, text]) => {
    const b = el('div', '', 'block'); knopf[id] = el('button', '', 'feld'); knopf[id].type = 'button'; knopf[id].disabled = !!gesperrt;
    knopf[id].onclick = () => { if (!monat.hidden && offen === id) monat.hidden = true; else zeigeMonat(id); };
    b.append(el('span', text), knopf[id]); tage.append(b); setzeTag(id, w[id]);
  });
  const setzeUhr = (id, t) => { w[id] = t; uhren[id].forEach((s, i) => { s.value = t.split(':')[i]; }); };
  [['von', 'Beginn'], ['bis', 'Ende']].forEach(([id, text]) => {
    const b = el('div', '', 'block'), z = el('div', '', 'uhrzeit');
    uhren[id] = [[24, 1, 'Stunde'], [60, 5, 'Minute']].map(([ende, schritt, was], i) => {
      const s = el('select'), werte = [];
      for (let n = 0; n < ende; n += schritt) werte.push(zwei(n));
      const da = w[id].split(':')[i]; // krumme Minuten wie 17:52 auch anbieten
      if (!werte.includes(da)) { werte.push(da); werte.sort(); }
      werte.forEach(x => { const o = el('option', x); o.value = x; s.append(o); });
      s.disabled = !!gesperrt; s.setAttribute('aria-label', text + ', ' + was);
      return s;
    });
    uhren[id].forEach(s => { s.onchange = () => {
      w[id] = uhren[id].map(x => x.value).join(':');
      if (id === 'von' && w.tag === w.bisTag && w.bis <= w.von) { // Ende eine Stunde später, wenn es sonst vor dem Beginn läge
        const h = w.von.split(':')[0], bis = h === '23' ? '23:55' : zwei(Number(h) + 1) + ':' + uhren.bis[1].value;
        setzeUhr('bis', bis);
      }
    }; });
    z.append(uhren[id][0], ':', uhren[id][1]); b.append(el('span', text), z); uhr.append(b); setzeUhr(id, w[id]);
  });
  box.append(zeile, tage, monat, uhr); bereit = true;
  return { box, lesen: () => Object.assign({}, w) };
}

const $ = id => document.getElementById(id);
const el = (tag, text, klasse) => { const e = document.createElement(tag); if (text) e.textContent = text; if (klasse) e.className = klasse; return e; };
const ROLLEN = { owner: 'darf alles, auch teilen', writer: 'darf ändern', writerWithoutPrivateAccess: 'darf ändern', reader: 'darf ansehen', freeBusyReader: 'sieht nur, wann belegt ist' };
let stand = null, personen = null, sicht = 'kalender';

let zugang = null; // { link, k }: nur im Speicher, solange die App offen und entsperrt ist

async function frage(funktion, args, mit) {
  const z = mit || zugang;
  if (!z) throw new Error('Die App ist gesperrt.');
  let r;
  try {
    // text/plain und ohne Anmeldedaten: so nimmt Google die Anfrage direkt an
    const antwort = await fetch(z.link, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ k: z.k, f: funktion, a: args || [] }) });
    r = await antwort.text();
  } catch (f) { throw new Error(navigator.onLine === false ? 'Du bist gerade offline.' : 'Das Skript ist nicht erreichbar. Stimmt der Link, und steht der Zugriff auf „Jeder“?'); }
  try { r = JSON.parse(r); } catch (f) { throw new Error('Das Skript hat nicht richtig geantwortet. Ist die neueste Version bereitgestellt?'); }
  if (!r.ok) throw new Error(r.fehler);
  return r.wert;
}

let beschaeftigt = 0;
async function ruf(funktion, args, danach, text) {
  if (beschaeftigt) return;
  const fuer = zugang, gesperrt = [...document.querySelectorAll('#app button, #fenster button')].filter(b => !b.disabled);
  beschaeftigt++;
  melde(text || 'Einen Moment …');
  gesperrt.forEach(b => { b.disabled = true; });
  const frei = () => { beschaeftigt--; gesperrt.forEach(b => { b.disabled = false; }); };
  let r;
  try { r = await frage(funktion, args); }
  catch (f) { frei(); if (fuer === zugang) melde('Das hat nicht geklappt: ' + f.message, true); return; }
  frei();
  if (fuer !== zugang) return; // inzwischen gesperrt
  melde('');
  danach(r);
}
function melde(text, zeigen) {
  $('meldung').textContent = text;
  const f = $('fensterMeldung');
  if (f) f.textContent = text;
  if (zeigen) ($('fenster').open && f ? f : $('meldung')).scrollIntoView({ block: 'center' });
}

function zeigeAlles(d) {
  $('eigene').replaceChildren(...d.kalender.filter(k => k.eigen).map((k, i) => {
    const l = el('label', '', 'wahl'), r = el('input');
    r.type = 'radio'; r.name = 'haupt'; r.value = k.kuerzel; r.checked = i === 0;
    l.append(r, k.name); return l;
  }));
  $('kopien').replaceChildren(...d.kalender.filter(k => !k.eigen).map(k => {
    const box = el('div', '', 'kopie'), l = el('label', '', 'wahl'), c = el('input'), n = el('input');
    c.type = 'checkbox'; c.value = k.kuerzel; n.type = 'text'; n.hidden = true;
    n.placeholder = 'Anderer Name (leer = gleicher Name)'; n.setAttribute('aria-label', 'Anderer Name in ' + k.name);
    c.onchange = () => { n.hidden = !c.checked; };
    l.append(c, k.name); box.append(l, n); return box;
  }));
  $('kuerzelListe').replaceChildren(...d.kalender.map(k => {
    const l = el('label'), z = el('div', '', 'uhrzeit'), i = el('input');
    i.type = 'text'; i.value = k.kuerzel; i.dataset.alt = k.kuerzel; i.required = true;
    i.autocapitalize = 'none'; i.autocomplete = 'off'; i.spellcheck = false; i.setAttribute('autocorrect', 'off');
    z.append('#', i); l.append(el('span', k.name), z);
    if (k.alte.length) l.append(el('span', 'Geht auch noch: ' + k.alte.map(a => '#' + a).join(', ')));
    return l;
  }));
  if (!neueZeit) leereZeit(d.heute);
  zeigeListe(d);
}

// Eigene Auswahl für Datum und Uhrzeit: immer Montag zuerst und 24 Stunden, egal wie das Gerät eingestellt ist.
const zwei = n => String(n).padStart(2, '0');
const alsTag = iso => new Date(iso + 'T12:00:00Z'), alsIso = d => d.toISOString().slice(0, 10);
const schreibTag = (iso, o) => alsTag(iso).toLocaleDateString('de-DE', Object.assign({ timeZone: 'UTC' }, o));

/** Baut die Auswahl. start: { ganztags, tag, bisTag, von, bis }. lesen() gibt dasselbe zurück. */
function zeitWahl(start, gesperrt) {
  const w = Object.assign({}, start, { von: start.von || '09:00', bis: start.bis || '10:00' });
  const box = el('div'), zeile = el('label', '', 'wahl'), ganz = el('input'), tage = el('div', '', 'zwei'), monat = el('div', '', 'monat'), uhr = el('div', '', 'zwei'), knopf = {}, uhren = {};
  let offen = null;
  ganz.type = 'checkbox'; ganz.checked = w.ganztags; ganz.disabled = !!gesperrt; zeile.append(ganz, 'Ganztägig');
  ganz.onchange = () => { w.ganztags = ganz.checked; uhr.hidden = ganz.checked; };
  uhr.hidden = !!w.ganztags; monat.hidden = true;
  const setzeTag = (id, iso) => {
    w[id] = iso;
    knopf[id].textContent = schreibTag(iso, { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
    knopf[id].setAttribute('aria-label', (id === 'tag' ? 'Von: ' : 'Bis: ') + schreibTag(iso, { dateStyle: 'full' }));
  };
  const zeigeMonat = (id, iso) => {
    offen = id;
    const erster = alsTag(iso.slice(0, 8) + '01'), jahr = erster.getUTCFullYear(), m = erster.getUTCMonth();
    const blaettern = (n, zeichen, text) => {
      const b = el('button', zeichen); b.type = 'button'; b.setAttribute('aria-label', text);
      b.onclick = () => zeigeMonat(id, alsIso(new Date(Date.UTC(jahr, m + n, 1, 12)))); return b;
    };
    const kopf = el('div', '', 'kopf'), feld = el('div', '', 'tage');
    kopf.append(blaettern(-1, '‹', 'Voriger Monat'), el('strong', schreibTag(alsIso(erster), { month: 'long', year: 'numeric' })), blaettern(1, '›', 'Nächster Monat'));
    ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].forEach(t => feld.append(el('span', t)));
    const anzahl = new Date(Date.UTC(jahr, m + 1, 0)).getUTCDate();
    for (let n = 1; n <= anzahl; n++) {
      const wert = jahr + '-' + zwei(m + 1) + '-' + zwei(n), b = el('button', String(n));
      b.type = 'button'; b.setAttribute('aria-pressed', wert === w[id]); b.setAttribute('aria-label', schreibTag(wert, { dateStyle: 'full' }));
      if (n === 1) b.style.gridColumnStart = (erster.getUTCDay() + 6) % 7 + 1;
      b.onclick = () => {
        if (id === 'tag') { // Dauer behalten: das Ende wandert mit
          const dauer = Math.round((alsTag(w.bisTag) - alsTag(w.tag)) / 864e5);
          setzeTag('tag', wert); setzeTag('bisTag', alsIso(new Date(alsTag(wert).getTime() + dauer * 864e5)));
        } else { setzeTag('bisTag', wert); if (wert < w.tag) setzeTag('tag', wert); }
        monat.hidden = true; knopf[id].focus();
      };
      feld.append(b);
    }
    monat.replaceChildren(kopf, feld); monat.hidden = false;
  };
  [['tag', 'Von'], ['bisTag', 'Bis']].forEach(([id, text]) => {
    const b = el('div', '', 'block'); knopf[id] = el('button', '', 'feld'); knopf[id].type = 'button'; knopf[id].disabled = !!gesperrt;
    knopf[id].onclick = () => { if (!monat.hidden && offen === id) monat.hidden = true; else zeigeMonat(id, w[id]); };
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
  box.append(zeile, tage, monat, uhr);
  return { box, lesen: () => Object.assign({}, w) };
}
let neueZeit = null;
function leereZeit(tag) {
  neueZeit = zeitWahl({ ganztags: false, tag: tag, bisTag: tag, von: '09:00', bis: '10:00' });
  $('neuZeit').replaceChildren(neueZeit.box);
}

function zeigeFragen(d) {
  $('fragen').replaceChildren(...(d.fragen || []).map(f => {
    const s = el('section', '', 'frage'), r = el('div', '', 'reihe');
    s.append(el('h2', 'Du verschiebst einen Termin, den ' + f.wer + ' erstellt hat'), el('p', '„' + f.name + '“: von ' + f.alt + ' auf ' + f.neu));
    if (!f.darfAlle) s.append(el('p', 'Das Original liegt in einem gesperrten Kalender und bleibt, wie es ist.'));
    [f.darfAlle && ['alle', 'Für alle verschieben'], ['meine', 'Nur bei mir verschieben'], ['zurueck', 'Rückgängig machen']].filter(Boolean).forEach(a => {
      const b = el('button', a[1]); b.onclick = () => ruf('frageBeantworten', [f.id, a[0]], zeigeListe); r.append(b);
    });
    s.append(r); return s;
  }), ...(d.loeschfragen || []).map(f => {
    const s = el('section', '', 'frage'), r = el('div', '', 'reihe');
    s.append(el('h2', '„' + f.name + '“ wurde in ' + f.wo + ' gelöscht'), el('p', f.uhr + (f.serie ? ', ganze Serie' : f.start ? ', nur dieser Termin der Serie' : '')));
    if (f.von) s.append(el('p', 'Das war das Original von ' + f.von + '.'));
    s.append(el('p', 'Er steht noch in: ' + f.noch));
    [['alle', 'Überall löschen'], ['dort', f.von ? 'Meinen behalten' : 'Nur dort löschen']].forEach(a => {
      const b = el('button', a[1]); b.onclick = () => ruf('loeschfrageBeantworten', [f.id, f.start, a[0]], zeigeListe); r.append(b);
    });
    s.append(r); return s;
  }));
}

function zeigeListe(d) {
  stand = d;
  zeigeFragen(d);
  const h = $('hinweise');
  h.hidden = !d.hinweise.length;
  h.replaceChildren(el('h2', 'Hinweise'), ...d.hinweise.map(x => el('p', x.wann + ': ' + x.text)));
  if (d.wartetAufLoeschen) {
    const b = el('button', 'Kopien wirklich löschen');
    b.onclick = () => { if (confirm('Die Kopien der verschwundenen Termine in den geteilten Kalendern löschen?')) ruf('loeschenBestaetigen', [], zeigeListe); };
    h.append(b, ' ');
  }
  const w = el('button', 'Hinweise ausblenden'); w.onclick = () => ruf('hinweiseLeeren', [], zeigeListe); h.append(w);

  const korb = d.papierkorb || [], k = $('papierkorb');
  k.hidden = !korb.length;
  k.querySelector('summary').textContent = 'Zuletzt gelöscht (' + korb.length + ')';
  k.querySelector('div').replaceChildren(el('p', 'Wiederherstellen holt den Termin in allen Kalendern zurück und verknüpft ihn wieder. Das geht 30 Tage lang.', 'leise'), ...korb.map(p => {
    const e = el('div', '', 'eintrag'), b = el('button', 'Wiederherstellen');
    e.append(el('h3', p.name), el('div', p.uhr + (p.serie ? ', Serie' : ''), 'leise'), el('div', 'Gelöscht am ' + p.wann + ' · ' + p.kalender.join(', '), 'leise'));
    if (p.ohneText) e.append(el('div', 'Die Notizen waren zu lang und kommen vielleicht nicht mit zurück.', 'leise'));
    b.className = 'abstand';
    b.onclick = () => ruf('wiederherstellen', [p.id], r => { zeigeListe(r); $('meldung').textContent = '„' + p.name + '“ ist wieder da.'; $('meldung').scrollIntoView({ block: 'center' }); }, 'Wird wiederhergestellt …');
    e.append(b); return e;
  }));

  $('links').replaceChildren(...(d.links.length ? d.links.map(l => {
    const e = el('div', '', 'eintrag'), m = l.teile.find(t => t.haupt);
    e.append(el('h3', m.name), el('div', l.tag.split('-').reverse().join('.') + ', ' + l.uhr + (l.serie ? ', Serie' : ''), 'leise'));
    l.teile.forEach(t => {
      const z = el('div', '', 'teil'), s = el('div');
      s.append(el('div', t.name), el('div', t.kalender + (t.haupt ? ' · Haupttermin' : '') + (t.fremd ? ' · von jemand anderem' : ''), 'leise'));
      z.append(s);
      if (!t.fremd) {
        const b = el('button', 'Umbenennen');
        b.onclick = () => { const n = prompt('Name in „' + t.kalender + '“', t.name); if (n && n.trim()) ruf('teilUmbenennen', [l.id, t.nr, n], zeigeListe); };
        z.append(b);
      }
      e.append(z);
    });
    if (l.teile.length > 1) {
      const n = el('label', '', 'wahl'), c = el('input');
      c.type = 'checkbox'; c.checked = !l.ohneNotizen;
      c.onchange = () => ruf('notizenTeilen', [l.id, c.checked], zeigeListe);
      const los = el('button', 'Verknüpfung lösen');
      los.onclick = () => { if (confirm('Verknüpfung lösen? Alle Termine bleiben stehen, gehen aber nicht mehr zusammen mit.')) ruf('linkLoesen', [l.id], zeigeListe); };
      n.append(c, 'Notizen teilen'); e.append(n, los);
    }
    return e;
  }) : [el('p', 'Noch keine verknüpften Termine.', 'leise')]));
}

// Doppelte: Vorschläge vom Skript, verknüpft wird nur, was angehakt ist.
const ARTEN = [
  ['gleich', 'Gleicher Name, gleiche Zeit', 'Schon angehakt. Nimm das Häkchen weg, wenn etwas nicht zusammengehört.'],
  ['name', 'Anderer Name oder ganztägig', 'Hake an, was zusammengehört. Jeder Kalender behält seinen Namen.'],
  ['zeit', 'Verschiedene Zeiten', 'Hake an, was zusammengehört, und wähle, welche Zeit stimmt.'],
  ['unsicher', 'Unsicher', 'Nur ungefähr zur gleichen Zeit. Hake nur an, was wirklich derselbe Termin ist.'],
];
let gruppen = [];

function zeigeDoppelte(d) {
  gruppen = d.gruppen.map(g => Object.assign(g, { zeitVon: null }));
  const raus = [];
  if (d.fehler.length) raus.push(el('p', 'Nicht gelesen werden konnte: ' + d.fehler.join(', '), 'leise'));
  if (!gruppen.length) raus.push(el('p', 'Keine doppelten Termine gefunden.', 'leise'));
  ARTEN.forEach(a => {
    const teil = gruppen.filter(g => g.art === a[0]);
    if (!teil.length) return;
    raus.push(el('h3', a[1] + ' (' + teil.length + ')'), el('p', a[2], 'leise'));
    teil.forEach(g => {
      const e = el('div', '', 'eintrag'), zeiten = el('label');
      e.append(el('h4', g.haupt.name), el('div', g.haupt.uhr + ' · ' + g.haupt.kalender + (g.haupt.serie ? ' · Serie' : ''), 'leise'));
      g.kopien.forEach(k => {
        const l = el('label', '', 'wahl'), c = el('input'), t = el('div');
        c.type = 'checkbox'; c.checked = k.an = k.art === 'gleich';
        c.onchange = () => { k.an = c.checked; neu(); };
        t.append(el('div', k.name), el('div', k.kalender + (k.uhr !== g.haupt.uhr ? ' · ' + k.uhr : '') + (k.von ? ' · von ' + k.von : ''), 'leise'));
        l.append(c, t); e.append(l);
      });
      const neu = () => { // Zeitwahl nur zeigen, wenn etwas mit anderer Zeit angehakt ist
        const andere = g.kopien.filter(k => k.an && k.andereZeit);
        zeiten.hidden = !andere.length;
        const s = el('select'), gesehen = {}, o = (w, t) => { const x = el('option', t); x.value = w; s.append(x); };
        o('?', 'Bitte wählen');
        [g.haupt].concat(andere).forEach(k => { if (!gesehen[k.uhr]) { gesehen[k.uhr] = 1; o(k.kal + '|' + k.id, k.uhr + ' (' + k.kalender + ')'); } });
        o('', 'Zeiten so lassen, wie sie sind');
        s.value = g.zeitVon === null ? '?' : g.zeitVon;
        if (s.selectedIndex < 0) s.value = '?';
        g.zeitVon = s.value === '?' ? null : s.value;
        s.onchange = () => { g.zeitVon = s.value === '?' ? null : s.value; };
        zeiten.replaceChildren(el('span', 'Welche Zeit stimmt?'), s);
        if (andere.some(k => k.von)) zeiten.append(el('span', 'Termine, die jemand anderes erstellt hat, werden dabei nicht verschoben.'));
        zaehle();
      };
      e.append(zeiten); raus.push(e); neu();
    });
  });
  $('gruppen').replaceChildren(...raus);
  zaehle();
}
const gewaehlt = () => gruppen.filter(g => g.kopien.some(k => k.an));
function zaehle() {
  const n = gewaehlt().length;
  $('leiste').hidden = !n;
  $('verknuepfen').textContent = n === 1 ? '1 Termin verknüpfen' : n + ' Termine verknüpfen';
}
const suche = danach => ruf('doppelteSuchen', [], d => { zeigeDoppelte(d); if (danach) danach(); }, 'Kalender werden durchsucht. Das kann eine Minute dauern …');
$('suchen').onclick = () => suche();
$('verknuepfen').onclick = () => {
  const liste = gewaehlt(), offen = liste.filter(g => g.zeitVon === null && g.kopien.some(k => k.an && k.andereZeit));
  if (offen.length) { $('meldung').textContent = 'Bitte wähle noch die richtige Zeit bei „' + offen[0].haupt.name + '“.'; $('meldung').scrollIntoView({ block: 'center' }); return; }
  const nur = x => ({ kal: x.kal, id: x.id }), alle = liste.map(g => {
    const k = g.kopien.filter(x => x.an);
    return { haupt: nur(g.haupt), kopien: k.map(nur), zeitVon: k.some(x => x.andereZeit) ? g.zeitVon : '' };
  });
  let fertig = 0; const fehler = [];
  const weiter = () => { // in kleinen Paketen, damit Google nicht abbricht
    if (!alle.length) {
      return suche(() => ruf('seiteLaden', [], d => { zeigeListe(d); $('meldung').textContent = fertig + ' verknüpft.' + (fehler.length ? ' Nicht geklappt: ' + fehler.join('; ') : ''); $('meldung').scrollIntoView({ block: 'center' }); }));
    }
    ruf('vorhandeneVerknuepfen', [alle.splice(0, 15)], r => { fertig += r.fertig; fehler.push(...r.fehler); weiter(); }, fertig + ' von ' + liste.length + ' verknüpft …');
  };
  weiter();
};

function zeigePersonen() {
  const wer = p => p.name || p.mail;
  const zeile = (links, rechts, p) => {
    const z = el('div', '', 'teil'), s = el('div');
    s.append(el('div', links), el('div', rechts, 'leise')); z.append(s);
    if (p && !p.ich && p.mail !== 'oeffentlich') {
      const b = el('button', p.name ? 'Name ändern' : 'Name geben');
      b.onclick = () => { const n = prompt('Name für ' + p.mail, p.name); if (n !== null) ruf('personNennen', [p.mail, n], r => { personen = r; zeigePersonen(); }); };
      z.append(b);
    }
    return z;
  };
  let teile;
  if (sicht === 'kalender') {
    teile = personen.map(k => {
      const e = el('div', '', 'eintrag');
      e.append(el('h3', k.name));
      if (k.gesperrt) e.append(el('div', 'Gesperrt: Das Skript ändert hier nie etwas.', 'leise'));
      if (k.fehler) e.append(el('p', 'Konnte nicht gelesen werden. Wahrscheinlich darfst du hier die Freigaben nicht sehen.', 'leise'));
      k.personen.forEach(p => e.append(zeile(wer(p), (p.name && !p.ich && p.mail !== 'oeffentlich' ? p.mail + ' · ' : '') + (ROLLEN[p.rolle] || p.rolle), p)));
      return e;
    });
  } else {
    const alle = {};
    personen.forEach(k => k.personen.forEach(p => { if (!p.ich) (alle[p.mail] = alle[p.mail] || { p: p, in: [] }).in.push(k.name + ' (' + (ROLLEN[p.rolle] || p.rolle) + ')'); }));
    teile = Object.values(alle).sort((a, b) => wer(a.p).localeCompare(wer(b.p))).map(a => {
      const e = el('div', '', 'eintrag');
      e.append(zeile(wer(a.p), a.p.name && a.p.mail !== 'oeffentlich' ? a.p.mail : '', a.p));
      a.in.forEach(n => e.append(el('div', n)));
      return e;
    });
    if (personen.some(k => k.fehler)) teile.push(el('p', 'Nicht vollständig: Einige Kalender konnten nicht gelesen werden.', 'leise'));
  }
  $('personenListe').replaceChildren(...teile);
}

const BEREICHE = ['kalender', 'neu', 'liste', 'doppelte', 'personen', 'kuerzel', 'mehr'];
function zeigeBereich(name) {
  const imMenue = document.querySelector('nav [data-tab=' + name + ']') ? name : 'mehr';
  BEREICHE.forEach(x => { $(x).hidden = x !== name; });
  document.querySelectorAll('nav button').forEach(x => x.setAttribute('aria-selected', x.dataset.tab === imMenue));
  scrollTo(0, 0);
}
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
  zeigeBereich(b.dataset.tab);
  if (b.dataset.tab === 'personen' && !personen) ruf('werSiehtWas', [], r => { personen = r; zeigePersonen(); });
});
document.querySelectorAll('[name=sicht]').forEach(r => r.onchange = () => { sicht = r.value; if (personen) zeigePersonen(); });
$('kuerzelForm').onsubmit = e => {
  e.preventDefault();
  const neu = {};
  $('kuerzelListe').querySelectorAll('input').forEach(i => { neu[i.dataset.alt] = i.value; });
  ruf('kuerzelSpeichern', [neu], d => { zeigeAlles(d); $('meldung').textContent = 'Kürzel sind gespeichert.'; $('meldung').scrollIntoView({ block: 'center' }); }, 'Wird gespeichert …');
};
$('abgleich').onclick = () => ruf('jetztAbgleichen', [], zeigeListe, 'Wird abgeglichen …');
$('form').onsubmit = e => {
  e.preventDefault();
  const f = { haupt: document.querySelector('[name=haupt]:checked').value, ohneNotizen: $('ohneNotizen').checked };
  ['name', 'ort', 'notizen'].forEach(k => f[k] = $(k).value);
  Object.assign(f, neueZeit.lesen());
  f.kopien = [...document.querySelectorAll('.kopie')].filter(b => b.querySelector('[type=checkbox]').checked)
    .map(b => ({ kuerzel: b.querySelector('[type=checkbox]').value, name: b.querySelector('[type=text]').value }));
  ruf('terminAnlegen', [f], d => {
    $('name').value = $('ort').value = $('notizen').value = ''; $('ohneNotizen').checked = false;
    document.querySelectorAll('.kopie').forEach(b => { b.querySelector('[type=checkbox]').checked = false; const n = b.querySelector('[type=text]'); n.value = ''; n.hidden = true; });
    leereZeit(heute()); zeigeListe(d); zeigeBereich('kalender'); ladeTermine('Termin ist eingetragen.');
  }, 'Wird eingetragen …');
};

/* ---------- Terminliste ---------- */

let termine = [], bisher = null, filter = 'meine';
const plusTage = (iso, n) => alsIso(new Date(alsTag(iso).getTime() + n * 864e5));
const heute = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });

function zeigeTermine() {
  const raus = [], h = heute();
  let tag = '';
  termine.filter(t => filter === 'alle' || t.eigen).forEach(t => {
    const wann = t.tag < h ? h : t.tag;
    if (wann !== tag) {
      tag = wann;
      const wort = tag === h ? 'Heute, ' : tag === plusTage(h, 1) ? 'Morgen, ' : '';
      raus.push(el('h3', wort + schreibTag(tag, { weekday: 'long', day: 'numeric', month: 'long' }), 'tagkopf' + (tag === h ? ' heute' : '')));
    }
    const b = el('button', '', 'termin'), farbe = el('i'), zeit = el('div', '', 'zeit'), text = el('div');
    if (/^#[0-9a-f]{6}$/i.test(t.farbe)) farbe.style.background = t.farbe;
    zeit.append(el('div', t.ganztags ? 'ganz-' : t.von), el('div', t.ganztags ? 'tägig' : t.bis));
    const wo = t.kalender.join(', ') + (t.von_wem ? ' · von ' + t.von_wem : '') + (t.bisTag > t.tag && t.bis !== '00:00' ? ' · bis ' + schreibTag(t.bisTag, { day: 'numeric', month: 'numeric' }) : '');
    text.append(el('div', t.name, 'titel'), el('div', wo, 'leise'));
    b.append(farbe, zeit, text);
    b.onclick = () => ruf('terminInfo', [t.kal, t.ev], zeigeTermin, 'Wird geöffnet …');
    raus.push(b);
  });
  $('termine').replaceChildren(...(raus.length ? raus : [el('p', 'Keine Termine in dieser Zeit.', 'leise')]));
  $('weitere').hidden = !bisher;
}
const ordne = liste => liste.sort((a, b) => (a.tag < heute() ? heute() : a.tag) + a.von < (b.tag < heute() ? heute() : b.tag) + b.von ? -1 : 1);

function nimmTermine(r, dazu) {
  const da = new Set(dazu ? termine.map(t => t.kal + '|' + t.ev) : []); // mehrtägige nicht doppelt
  termine = ordne((dazu ? termine : []).concat(r.termine.filter(t => !da.has(t.kal + '|' + t.ev))));
  bisher = r.bis;
  zeigeTermine();
  if (r.fehler.length) melde('Nicht gelesen werden konnte: ' + r.fehler.join(', '));
}
function ladeTermine(danachText) {
  const tage = bisher ? Math.max(28, Math.round((alsTag(bisher) - alsTag(heute())) / 864e5)) : 28;
  return ruf('termineLaden', [heute(), tage], r => { nimmTermine(r); if (danachText) melde(danachText); }, 'Termine werden geladen …');
}
$('weitere').onclick = () => ruf('termineLaden', [bisher, 28], r => nimmTermine(r, true), 'Termine werden geladen …');
document.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => {
  filter = b.dataset.filter;
  document.querySelectorAll('[data-filter]').forEach(x => x.setAttribute('aria-pressed', x === b));
  zeigeTermine();
});
/** Alles auf den neuesten Stand bringen: verknüpfte Termine abgleichen, dann neu laden. */
const aktualisieren = () => ruf('jetztAbgleichen', [], d => { zeigeListe(d); ladeTermine(); }, 'Wird aktualisiert …');
$('neuLaden').onclick = aktualisieren;

/* ---------- Ein Termin ---------- */

function zeigeTermin(t) {
  const f = $('fenster'), kopf = el('div', '', 'kopf'), zu = el('button', 'Schließen'), titel = el('h2', t.name || '(ohne Namen)');
  titel.id = 'fensterTitel';
  zu.onclick = () => f.close();
  kopf.append(titel, zu);
  const meldung = el('p', '', 'leise'); meldung.id = 'fensterMeldung'; meldung.setAttribute('role', 'status');
  const neu = r => { termineAlt = true; zeigeTermin(r); };

  const daten = el('section'), feld = (text, wert, art) => {
    const l = el('label'), i = el(art === 'lang' ? 'textarea' : 'input');
    if (art === 'lang') i.rows = 4; else i.type = art || 'text';
    i.value = wert; i.disabled = !t.darf; l.append(el('span', text), i); return [l, i];
  };
  const [lName, name] = feld('Name', t.name), [lOrt, ort] = feld('Ort', t.ort), [lNotiz, notiz] = feld('Notizen', t.notizen, 'lang');
  const zeit = zeitWahl(t, !t.darf), zeitVorher = zeit.lesen();
  daten.append(lName, zeit.box, lOrt, lNotiz);
  if (t.serie) daten.append(el('p', 'Termin einer Serie: Eine neue Zeit gilt nur für diesen Tag. Name, Ort und Notizen gelten für die ganze Serie.', 'leise'));
  const aenderung = () => {
    const d = {}, z = zeit.lesen(), v = zeitVorher;
    if (name.value !== t.name) d.name = name.value;
    if (ort.value !== t.ort) d.ort = ort.value;
    if (notiz.value !== t.notizen) d.notizen = notiz.value;
    if (z.ganztags !== v.ganztags || z.tag !== v.tag || z.bisTag !== v.bisTag || (!z.ganztags && (z.von !== v.von || z.bis !== v.bis))) d.zeit = { ganztags: z.ganztags, tag: z.tag, bisTag: z.bisTag, von: z.von, bis: z.bis };
    return d;
  };
  if (t.darf) {
    const s = el('button', 'Speichern', 'haupt');
    s.onclick = () => {
      const d = aenderung();
      if (!Object.keys(d).length) return melde('Du hast nichts geändert.', true);
      ruf('terminAendern', [t.kal, t.ev, d], r => { neu(r); melde(t.link ? 'Gespeichert, auch in den verknüpften Kalendern.' : 'Gespeichert.', true); }, 'Wird gespeichert …');
    };
    daten.append(s);
  } else daten.append(el('p', 'Diesen Termin hat ' + t.von_wem + ' erstellt. Übernimm ihn, um ihn zu verknüpfen.', 'leise'));

  // Erst speichern oder verwerfen, bevor etwas anderes die Felder überschreibt
  const sicher = tun => { if (!Object.keys(aenderung()).length || confirm('Deine Änderungen oben sind noch nicht gespeichert. Trotzdem weiter?')) tun(); };
  const eigene = stand.kalender.filter(k => k.eigen), wo = el('section');
  wo.append(el('h2', 'In diesen Kalendern'));
  t.teile.forEach(x => {
    const z = el('div', '', 'teil'), s = el('div');
    s.append(el('div', x.kalender), el('div', (x.name || '(ohne Namen)') + (x.fremd ? ' · Original von jemand anderem' : ''), 'leise'));
    z.append(s);
    if (t.link && !x.fremd) {
      const r = el('div', '', 'reihe'), u = el('button', 'Umbenennen');
      u.onclick = () => sicher(() => { const n = prompt('Name in „' + x.kalender + '“', x.name); if (n && n.trim()) ruf('teilUmbenennen', [t.link, x.nr, n], () => { termineAlt = true; ruf('terminInfo', [t.kal, t.ev], zeigeTermin); }); });
      r.append(u);
      if (!x.haupt) {
        const w = el('button', 'Wegnehmen');
        w.onclick = () => sicher(() => { if (confirm((t.serie ? 'Die ganze Serie' : 'Den Termin') + ' aus „' + x.kalender + '“ wegnehmen?')) ruf('terminKalender', [t.kal, t.ev, x.kuerzel, false], neu); });
        r.append(w);
      }
      z.append(r);
    }
    wo.append(z);
  });
  const auswahl = (text, liste, tun) => {
    const l = el('label', '', 'abstand'), s = el('select');
    [{ kuerzel: '', name: 'Bitte wählen' }].concat(liste).forEach(k => { const o = el('option', k.name); o.value = k.kuerzel; s.append(o); });
    s.onchange = () => { const w = s.value; s.value = ''; if (w) sicher(() => tun(w)); };
    l.append(el('span', text), s); wo.append(l);
  };
  if (t.eigen) {
    if (t.frei.length) auswahl('Auch eintragen in', t.frei, w => ruf('terminKalender', [t.kal, t.ev, w, true], neu, 'Wird eingetragen …'));
    auswahl('Verschieben nach', eigene.filter(k => k.kuerzel !== t.mein), w => ruf('terminVerschieben', [t.kal, t.ev, w], neu, 'Wird verschoben …'));
  } else auswahl('Übernehmen in', eigene, w => ruf('uebernehmen', [t.kal, t.ev, w], neu, 'Wird übernommen …'));
  if (t.link) {
    const l = el('label', '', 'wahl'), c = el('input'); c.type = 'checkbox'; c.checked = !t.ohneNotizen;
    c.onchange = () => ruf('notizenTeilen', [t.link, c.checked], () => ruf('terminInfo', [t.kal, t.ev], zeigeTermin));
    l.append(c, 'Notizen teilen'); wo.append(l);
  }

  const teile = [kopf, meldung, daten, wo];
  if (t.darf) {
    const weg = (text, frageText, einzeln) => {
      const b = el('button', text, 'gefahr voll abstand');
      b.onclick = () => { if (confirm(frageText)) ruf('terminLoeschen', [t.kal, t.ev, einzeln], d => { termineAlt = true; zeigeListe(d); f.close(); }, 'Wird gelöscht …'); };
      teile.push(b);
    };
    const ueberall = t.link ? ' Das gilt für alle verknüpften Kalender.' : '', zurueck = t.link ? ' Du findest ihn danach unter „Zuletzt gelöscht“.' : ' In der App kannst du das nicht rückgängig machen.';
    if (t.serie) weg('Nur diesen Tag löschen', 'Nur diesen einen Termin löschen?' + ueberall, true);
    weg(t.serie ? 'Ganze Serie löschen' : 'Löschen', (t.serie ? 'Die ganze Serie löschen?' : 'Diesen Termin löschen?') + ueberall + zurueck, false);
  }
  f.replaceChildren(...teile);
  f.oncancel = e => { if (beschaeftigt) e.preventDefault(); };
  if (!f.open) f.showModal();
  f.scrollTop = 0;
}
let termineAlt = false;
$('fenster').onclose = () => { $('fenster').replaceChildren(); if (termineAlt && zugang) { termineAlt = false; ruf('seiteLaden', [], d => { zeigeListe(d); ladeTermine(); }, 'Termine werden geladen …'); } };

/* ---------- Öffnen und Sperren ---------- */

let wegSeit = 0;
function zeigeStart(text) {
  $('app').hidden = true; $('start').hidden = false;
  $('einrichten').hidden = Tresor.da(); $('entsperren').hidden = !Tresor.da();
  $('startMeldung').textContent = text || '';
}
function sperren(text) {
  zugang = null; termine = []; stand = personen = null; bisher = null; gruppen = [];
  if ($('fenster').open) $('fenster').close();
  ['termine', 'links', 'fragen', 'hinweise', 'gruppen', 'personenListe'].forEach(id => $(id).replaceChildren());
  $('papierkorb').querySelector('div').replaceChildren();
  $('form').reset(); neueZeit = null;
  melde(''); zeigeStart(text);
}
function oeffnen(z) {
  zugang = z;
  ['passwort', 'ePasswort', 'ePasswort2', 'eSchluessel', 'eLink'].forEach(id => { $(id).value = ''; });
  $('start').hidden = true; $('app').hidden = false;
  zeigeBereich('kalender');
  ruf('seiteLaden', [], async d => { zeigeAlles(d); await ladeTermine(); if (zugang === z) aktualisieren(); }, 'Wird geladen …');
}
async function mitStart(knopf, text, tun) {
  knopf.disabled = true; $('startMeldung').textContent = text;
  try { await tun(); } catch (f) { $('startMeldung').textContent = f.message; }
  knopf.disabled = false;
}
$('einrichten').onsubmit = e => {
  e.preventDefault();
  mitStart(e.target.querySelector('button'), 'Verbindung wird geprüft …', async () => {
    const z = { link: $('eLink').value.trim(), k: $('eSchluessel').value.replace(/\s+/g, '') };
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(z.link)) throw new Error('Der Link muss mit https://script.google.com/macros/s/ anfangen und auf /exec enden.');
    if ($('ePasswort').value !== $('ePasswort2').value) throw new Error('Die beiden Passwörter sind nicht gleich.');
    await frage('seiteLaden', [], z);
    await Tresor.speichern(z, $('ePasswort').value);
    oeffnen(z);
  });
};
$('entsperren').onsubmit = e => {
  e.preventDefault();
  mitStart(e.target.querySelector('button'), 'Wird geöffnet …', async () => oeffnen(await Tresor.oeffnen($('passwort').value)));
};
const vergiss = () => { if (confirm('Die Verbindung auf diesem Gerät löschen? Deine Termine und Verknüpfungen bleiben. Zum Verbinden brauchst du wieder den Link und einen Schlüssel.')) { Tresor.loeschen(); sperren(); } };
$('vergessen').onclick = $('trennen').onclick = vergiss;
$('sperren').onclick = () => sperren();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { wegSeit = Date.now(); return; }
  if (!zugang || !wegSeit) return;
  const weg = Date.now() - wegSeit;
  if (weg > 10 * 6e4) sperren('Nach 10 Minuten automatisch gesperrt.');
  else if (weg > 6e4 && !$('fenster').open && !$('kalender').hidden) aktualisieren();
});
zeigeStart();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

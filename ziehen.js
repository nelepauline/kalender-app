// Termine in Tag, Woche und Monat ziehen: verschieben, oder am Ende anfassen und verlängern.
// Maus: einfach ziehen. Finger: kurz halten, dann ziehen (sonst wird gescrollt oder geblättert).
let zieht = null, ebenGezogen = 0, spaeterZeichnen = false;
const RASTER = 15; // Minuten

/** Erst mit dem neuen Skript (umfang), denn nur das fragt bei geschützten Kalendern nach. Nur Termine, die ich ändern darf: meine, verknüpfte und selbst eingetragene. */
const darfZiehen = t => !!ein.umfang && !t.k.gesperrt && (t.k.art === 'mein' || (t.k.art === 'geteilt' && (!!t.key || !t.wem)));
/** Zeit als Minuten seit Mitternacht des Tages bezug. */
const alsMinuten = (tag, uhr, bezug) => tageDazwischen(bezug, tag) * 1440 + minuten(uhr);
const ausMinuten = (m, bezug) => { const t = Math.floor(m / 1440); return [plusTage(bezug, t), alsUhr(m - t * 1440)]; };

/** Auswahl bei Serien. Ergebnis: 'einer', 'alle' oder null = abbrechen. */
function fragUmfang(text) {
  return new Promise(fertig => {
    const f = $('umfang'), knopf = (name, wert, klasse) => { const b = el('button', name, klasse); b.type = 'button'; b.onclick = () => { antwort = wert; f.close(); }; return b; };
    let antwort = null;
    f.replaceChildren(el('h2', 'Termin einer Serie'), el('p', text, 'leise'), knopf('Nur dieser Termin', 'einer', 'haupt'), knopf('Ganze Serie', 'alle', 'voll'), knopf('Abbrechen', null, 'voll'));
    f.children[0].id = 'umfangTitel';
    f.onclose = () => fertig(antwort);
    f.showModal();
  });
}
const ALLE_HINWEIS = 'Bei „Ganze Serie“ ändern sich auch vergangene Termine. Einzeln verschobene Tage können dabei zurückspringen.';

/** Welcher Tag (und welche Uhrzeit) liegt unter dem Zeiger? */
function unterZeiger(x, y) {
  const f = document.elementsFromPoint(x, y).find(e => e.dataset && e.dataset.tag);
  if (!f) return null;
  const r = f.getBoundingClientRect(), ab = wahl.stunden === 'alle' ? 0 : 6;
  return { tag: f.dataset.tag, spalte: f.classList.contains('spalte') ? f : null, minute: ab * 60 + (y - r.top) / r.height * (24 - ab) * 60 };
}

function machZiehbar(b, t, art) {
  if (!darfZiehen(t)) return;
  b.classList.add('ziehbar');
  b.addEventListener('contextmenu', e => { if (zieht) e.preventDefault(); });
  b.addEventListener('dragstart', e => e.preventDefault());
  b.addEventListener('pointerdown', e => {
    if (e.button || !e.isPrimary || zieht || b.classList.contains('ghost')) return;
    const start = { x: e.clientX, y: e.clientY }, finger = e.pointerType !== 'mouse', r = b.getBoundingClientRect();
    const rand = finger ? 16 : 8, unten = art === 'feld';
    // Am Ende angefasst? Nur dort, wo der Termin wirklich aufhört, und nur, wenn daneben noch Platz zum Verschieben ist.
    const ende = unten ? unterZeiger(r.left + r.width / 2, r.bottom - 3) : unterZeiger(r.right - 3, r.top + r.height / 2);
    const laenger = (unten ? r.bottom - e.clientY <= Math.min(rand, r.height / 3) : t.balken && r.right - e.clientX <= Math.min(rand, r.width / 3)) && !!ende && ende.tag === t.bisTag;
    let warten = 0;
    const los = () => {
      const p = unterZeiger(start.x, start.y);
      if (!p || zieht) return auf();
      zieht = { b, t, art, laenger, griff: p, x: start.x, y: start.y, neu: null, bewegt: false, weg: aufraeumen };
      wisch = null; b.classList.add('gezogen'); document.body.classList.add('amZiehen');
      if (laenger) document.body.classList.add(unten ? 'laengerUnten' : 'laengerRechts');
      rolle();
    };
    const zu = ev => {
      if (ev.pointerId !== e.pointerId) return;
      const weit = Math.hypot(ev.clientX - start.x, ev.clientY - start.y);
      if (!zieht) {
        if (finger) { if (weit > 8) auf(); return; }
        if (weit < 5) return;
        los(); if (!zieht) return;
      }
      zieht.x = ev.clientX; zieht.y = ev.clientY; if (weit > 4) zieht.bewegt = true;
      zeigeZiel();
    };
    const fertig = ev => {
      if (ev.pointerId !== e.pointerId) return;
      const z = zieht; auf();
      if (!z || z.b !== b) return;
      if (z.bewegt) ebenGezogen = Date.now();
      aufraeumen();
      if (ev.type === 'pointerup' && z.neu) speichereZiehen(t, z.neu);
    };
    const taste = ev => { if (ev.key === 'Escape' && zieht) { ebenGezogen = Date.now(); auf(); aufraeumen(); } };
    function auf() { clearTimeout(warten); removeEventListener('pointermove', zu); removeEventListener('pointerup', fertig); removeEventListener('pointercancel', fertig); removeEventListener('keydown', taste, true); }
    addEventListener('pointermove', zu); addEventListener('pointerup', fertig); addEventListener('pointercancel', fertig); addEventListener('keydown', taste, true);
    if (finger) warten = setTimeout(los, 380);
  });
}
function aufraeumen() {
  if (zieht) zieht.b.classList.remove('gezogen');
  zieht = null;
  document.body.classList.remove('amZiehen', 'laengerUnten', 'laengerRechts');
  document.querySelectorAll('.ghost').forEach(g => g.remove());
  document.querySelectorAll('.ziel').forEach(g => g.classList.remove('ziel'));
  if (spaeterZeichnen) { spaeterZeichnen = false; zeichne(); }
}

/** Rechnet aus, wo der Termin landen würde, und zeigt es an. */
function zeigeZiel() {
  const z = zieht, t = z.t, p = unterZeiger(z.x, z.y);
  if (!p) return;
  const b0 = t.tag, von = t.ganz ? 0 : alsMinuten(t.tag, t.von, b0), bis = t.ganz ? 0 : alsMinuten(t.bisTag, t.bis, b0);
  let neu;
  if (z.art === 'feld') {
    if (!p.spalte) return;
    const ab = wahl.stunden === 'alle' ? 0 : 360, m = tageDazwischen(b0, p.tag) * 1440 + p.minute;
    if (z.laenger) neu = [von, Math.max(von + RASTER, Math.round(m / RASTER) * RASTER)];
    else {
      const griff = tageDazwischen(b0, z.griff.tag) * 1440 + z.griff.minute;
      let n = von + Math.round((m - griff) / RASTER) * RASTER; // krumme Minuten wie 17:52 bleiben krumm
      const tag = Math.floor(n / 1440) * 1440;
      if (z.griff.tag === t.tag && von >= ab) n = Math.min(Math.max(n, tageDazwischen(b0, p.tag) * 1440 + ab), tageDazwischen(b0, p.tag) * 1440 + 1425);
      else n = Math.max(n, tag);
      neu = [n, n + bis - von];
    }
    const [tag, v] = ausMinuten(neu[0], b0), [bisTag, e] = ausMinuten(neu[1], b0);
    z.neu = { ganztags: false, tag, bisTag, von: v, bis: e };
  } else if (z.laenger) {
    const bisTag = p.tag < t.tag ? t.tag : p.tag;
    if (!t.ganz && alsMinuten(bisTag, t.bis, b0) <= von) return;
    z.neu = t.ganz ? { ganztags: true, tag: t.tag, bisTag } : zeitVon(t, 0, tageDazwischen(t.bisTag, bisTag));
  } else { const n = tageDazwischen(z.griff.tag, p.tag); z.neu = zeitVon(t, n, n); }
  const g = zeitVon(t, 0, 0);
  const gleich = ['tag', 'bisTag', 'von', 'bis'].every(k => (g[k] || '') === (z.neu[k] || ''));
  zeigeGeist(z.neu);
  if (gleich) z.neu = null;
}
/** Zeit des Termins, um Tage verschoben, so wie das Skript sie braucht (Mitternacht = Folgetag 00:00). */
function zeitVon(t, vonTage, bisTage) {
  if (t.ganz) return { ganztags: true, tag: plusTage(t.tag, vonTage), bisTag: plusTage(t.bisTag, bisTage) };
  const nacht = t.bis === '24:00';
  return { ganztags: false, tag: plusTage(t.tag, vonTage), bisTag: plusTage(t.bisTag, bisTage + (nacht ? 1 : 0)), von: t.von, bis: nacht ? '00:00' : t.bis };
}
function zeigeGeist(n) {
  document.querySelectorAll('.ghost').forEach(g => g.remove());
  document.querySelectorAll('.ziel').forEach(g => g.classList.remove('ziel'));
  const letzter = n.bis === '00:00' && n.bisTag > n.tag ? plusTage(n.bisTag, -1) : n.bisTag;
  if (zieht.art !== 'feld') { document.querySelectorAll('.mzelle, .gzelle').forEach(c => c.classList.toggle('ziel', c.dataset.tag >= n.tag && c.dataset.tag <= letzter)); return; }
  const ab = wahl.stunden === 'alle' ? 0 : 6;
  document.querySelectorAll('.spalte').forEach(sp => {
    const d = sp.dataset.tag;
    if (d < n.tag || d > letzter) return;
    const oben = Math.max(d === n.tag ? minuten(n.von) : 0, ab * 60), unten = d === n.bisTag ? minuten(n.bis) : 1440;
    if (unten <= oben) return;
    const g = el('div', '', 'chip feld ghost'); g.append(el('span', n.von + '–' + n.bis, 'name'));
    g.style.setProperty('--f', ton(zieht.t.farbe)); g.style.setProperty('--k', ton(zieht.t.k.farbe)); g.classList.toggle('pastell', !!pastell(zieht.t.farbe));
    g.style.top = 'calc(var(--h) * ' + (oben / 60 - ab) + ')'; g.style.height = 'calc(var(--h) * ' + (unten - oben) / 60 + ' - 2px)'; g.style.left = '0'; g.style.width = 'calc(100% - 2px)';
    sp.append(g);
  });
}
/** Am oberen oder unteren Rand weiterscrollen. */
function rolle() {
  if (!zieht) return;
  const b = $('buehne'), r = b.getBoundingClientRect(), oben = r.top + (b.querySelector('.rkopf') || { offsetHeight: 0 }).offsetHeight, d = zieht.y > r.bottom - 36 ? 8 : zieht.y < oben + 24 ? -8 : 0;
  if (d && zieht.bewegt && zieht.art === 'feld') { const alt = b.scrollTop; b.scrollTop += d; if (b.scrollTop !== alt) zeigeZiel(); }
  requestAnimationFrame(rolle);
}

/** Sofort am neuen Platz zeigen, dann speichern. Klappt es nicht, wird neu geladen. */
async function speichereZiehen(t, neu, zurueck) {
  let umfang = '';
  if (t.serie && ein.umfang && !zurueck) { umfang = await fragUmfang('Was möchtest du ändern? ' + ALLE_HINWEIS); if (!umfang) return; }
  if (zurueck && t.serie) umfang = 'einer';
  const alt = zeitVon(t, 0, 0), z = zugang, d = { zeit: neu, gezogen: true };
  if (umfang) d.umfang = umfang;
  if (zurueck) d.ja = true;
  if (umfang !== 'alle') {
    const nacht = !neu.ganztags && neu.bis === '00:00' && neu.bisTag > neu.tag;
    lager.forEach(f => f.termine.forEach(x => { if (t.key ? x.key === t.key : x.kal === t.kal && x.ev === t.ev) Object.assign(x, { tag: neu.tag, bisTag: nacht ? plusTage(neu.bisTag, -1) : neu.bisTag }, neu.ganztags ? {} : { von: neu.von, bis: nacht ? '24:00' : neu.bis }); }));
    zeichne();
  }
  laeuft++; zeigeArbeit(); melde('Wird gespeichert …', true);
  try {
    const r = await frage('terminSpeichern', [t.kal, t.ev, d]);
    if (z !== zugang) return;
    if (r && r.nachfrage) { // geteilt mit anderen: nie aus Versehen ändern
      if (!confirm('Dieser Termin steht auch im Kalender „' + r.nachfrage + '“. Dort wirklich auch ändern?')) { melde('Nichts geändert.'); veraltet(); return; }
      await frage('terminSpeichern', [t.kal, t.ev, Object.assign(d, { ja: true })]);
      if (z !== zugang) return;
    }
    melde(zurueck ? 'Rückgängig gemacht.' : 'Geändert.', !zurueck);
    if (!zurueck && umfang !== 'alle') {
      const b = el('button', 'Rückgängig'), jetztSo = Object.assign({}, t, { tag: neu.tag, bisTag: neu.bisTag, von: neu.von, bis: neu.bis });
      b.type = 'button'; b.onclick = () => speichereZiehen(jetztSo, alt, true); $('meldung').append(' ', b);
    }
    frischeStand();
  } catch (f) { if (z === zugang) melde('Das hat nicht geklappt: ' + f.message, true); }
  finally { laeuft--; zeigeArbeit(); }
  if (z === zugang) veraltet();
}

// Nach dem Ziehen nicht auch noch den Termin öffnen oder einen neuen anlegen
document.addEventListener('click', e => { if (Date.now() - ebenGezogen < 350 && $('buehne').contains(e.target)) { e.stopPropagation(); e.preventDefault(); } }, true);
document.addEventListener('touchmove', e => { if (zieht) e.preventDefault(); }, { passive: false });

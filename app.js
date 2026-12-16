// Verbindung zum Skript, Seitenleiste, Eingang, Öffnen und Trennen
let stand = null;
let zugang = null; // { link, k }: nur im Speicher, solange die App offen ist

async function frage(funktion, args, mit) {
  const z = mit || zugang;
  if (!z) throw new Error('Die App ist nicht verbunden.');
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
/** Für alles, was etwas ändert: sperrt die Knöpfe, zeigt eine Meldung und ruft danach(Antwort) auf. */
async function ruf(funktion, args, danach, text) {
  if (beschaeftigt) return;
  const fuer = zugang, gesperrt = [...document.querySelectorAll('dialog button, dialog select, dialog input, #seite button')].filter(b => !b.disabled);
  beschaeftigt++;
  melde(text || 'Einen Moment …');
  gesperrt.forEach(b => { b.disabled = true; });
  const frei = () => { beschaeftigt--; gesperrt.forEach(b => { b.disabled = false; }); };
  let r;
  try { r = await frage(funktion, args); }
  catch (f) { frei(); if (fuer === zugang) melde('Das hat nicht geklappt: ' + f.message, true); return; }
  frei();
  if (fuer !== zugang) return; // inzwischen getrennt
  melde('');
  danach(r);
}
let meldungWeg = 0;
/** bleibt: true = stehen lassen, bis etwas Neues passiert. */
function melde(text, bleibt) {
  clearTimeout(meldungWeg);
  document.querySelectorAll('.meldung').forEach(m => { m.textContent = text; });
  if (text && !bleibt && !beschaeftigt) meldungWeg = setTimeout(() => melde(''), 4000);
  if (text && bleibt) meldungWeg = setTimeout(() => melde(''), 12000);
}

function zeigeAlles(d) {
  $('kuerzelListe').replaceChildren(...d.kalender.map(k => {
    const l = el('label'), z = el('div', '', 'uhrzeit'), i = el('input');
    i.type = 'text'; i.value = k.kuerzel; i.dataset.alt = k.kuerzel; i.required = true;
    i.autocapitalize = 'none'; i.autocomplete = 'off'; i.spellcheck = false; i.setAttribute('autocorrect', 'off');
    z.append('#', i); l.append(el('span', k.name), z);
    if (k.alte.length) l.append(el('span', 'Geht auch noch: ' + k.alte.map(a => '#' + a).join(', ')));
    return l;
  }));
  zeigeListe(d);
}
/** Ist ein Kalender verschwunden, herausgenommen oder wieder da? Dann die Kalenderliste neu holen. */
async function pruefeKalender(d) {
  const weg = (d.verschwunden || []).map(v => v.id), z = zugang;
  if (!ein.kalender.some(k => (k.art === 'weg') !== weg.includes(k.id))) return;
  try { const e = await frage('einstellungenLaden', []); if (z !== zugang) return; ein = e; zeigeKalender(); zeichne(); lade(); ladeEingang(); } catch (f) { /* beim nächsten Mal */ }
}
/** Fragen, Hinweise und verknüpfte Termine leise neu holen. */
async function frischeStand() {
  const z = zugang;
  try { const d = await frage('seiteLaden', []); if (z === zugang) zeigeListe(d); } catch (f) { /* beim nächsten Mal */ }
}

/* ---------- Seitenleiste ---------- */

const breit = () => innerWidth >= 1000;
function zeigeSeite(an) {
  $('seite').hidden = !an; $('schleier').hidden = !an || breit();
  $('menue').setAttribute('aria-expanded', an);
}
$('menue').onclick = () => zeigeSeite($('seite').hidden);
$('schleier').onclick = () => zeigeSeite(false);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('schleier').hidden) zeigeSeite(false); });
let warBreit = breit();
addEventListener('resize', () => { if (breit() !== warBreit) { warBreit = breit(); zeigeSeite(warBreit); } });

/** Einstellung sofort zeigen und im Hintergrund speichern; klappt es nicht, wieder zurück. */
async function merke(funktion, args, zurueck) {
  const z = zugang;
  try { await frage(funktion, args); }
  catch (f) { if (z === zugang) { zurueck(); zeigeKalender(); zeichne(); melde('Nicht gespeichert: ' + f.message, true); } }
}
const SICHTEN = { tag: 'Tag', dreitage: '3 Tage', woche: 'Woche', monat: 'Monat', liste: 'Liste' };
const kalenderFarbe = k => farbFeld(k.farbe, 'Farbe von ' + k.name, f => { const alt = k.farbe; k.farbe = f; zeigeKalender(); zeichne(); merke('farbeSetzen', [k.id, f], () => { k.farbe = alt; }); });
/** Ein Kalender: Farbe und in welchen Ansichten er zu sehen ist. */
function zeigeKalenderEins(k) {
  const box = $('kalenderEins'), farbe = el('div', '', 'zeilewahl');
  farbe.append(el('span', 'Farbe'), kalenderFarbe(k));
  box.replaceChildren(farbe, el('h2', 'Zeigen in'), ...Object.keys(SICHTEN).map(a => {
    const l = el('label', '', 'wahl an'), c = el('input'); c.type = 'checkbox'; c.checked = !(k.ohne || []).includes(a);
    c.onchange = () => {
      const alt = k.ohne || []; k.ohne = Object.keys(SICHTEN).filter(x => x === a ? !c.checked : alt.includes(x));
      zeigeKalender(); zeichne();
      merke('ansichtenSetzen', [k.id, k.ohne], () => { k.ohne = alt; c.checked = !alt.includes(a); });
    };
    l.append(c, el('span', SICHTEN[a])); return l;
  }), el('p', '„3 Tage“ gibt es nur am iPhone. Das gilt auf allen Geräten, bei „Meine“ und bei „Geteilt“.', 'leise'));
  zeigeBereich('kalenderEins', k.name);
}
let waehlt = false; // links gerade die Auswahl ändern
/** Links stehen nur die Kalender der aktuellen Ansicht. Beim Ändern stehen alle da, mit Häkchen. */
function zeigeKalender() {
  $('geburtstage').hidden = ein.gruppen.some(g => g.gratulieren);
  const raus = [], filter = wahl.filter, kopf = el('div', '', 'auswahlkopf'), knopf = el('button', waehlt ? 'Fertig' : 'Auswählen', 'klein');
  knopf.type = 'button'; knopf.onclick = () => { waehlt = !waehlt; zeigeKalender(); $('kalenderListe').querySelector('.auswahlkopf button').focus(); };
  kopf.append(el('strong', 'Ansicht „' + (filter === 'alle' ? 'Geteilt' : 'Meine') + '“'), knopf); raus.push(kopf);
  if (waehlt) raus.push(el('p', 'Hake an, was du hier sehen willst.', 'leise'));
  const setze = (wen, an) => {
    if (filter === 'alle') {
      const vorher = wen.map(k => k.an); wen.forEach(k => { k.an = an; });
      merke('sichtbarSetzen', [Object.fromEntries(wen.map(k => [k.id, an]))], () => wen.forEach((k, i) => { k.an = vorher[i]; }));
    } else { wahl.meine = Object.assign({}, wahl.meine, Object.fromEntries(wen.map(k => [kurzform(k.id), an]))); merkeWahl(); }
    zeigeKalender(); zeichne(); lade();
  };
  [['mein', 'Meine Kalender'], ['geteilt', 'Geteilte Kalender'], ['lesen', 'Weitere (nur ansehen)']].forEach(([art, text]) => {
    const liste = ein.kalender.filter(k => k.art === art && (waehlt || sichtbar(k)));
    if (!liste.length) return;
    if (waehlt) {
      const z = el('label', '', 'kalgruppe'), alle = el('input'), da = liste.filter(sichtbar).length;
      alle.type = 'checkbox'; alle.checked = da === liste.length; alle.indeterminate = da > 0 && da < liste.length; alle.setAttribute('aria-label', text + ' alle zeigen');
      alle.onchange = () => setze(liste, alle.checked);
      z.append(el('h2', text), alle); raus.push(z);
    } else raus.push(el('h2', text));
    liste.forEach(k => {
      const z = el('div', '', 'kal'), l = el(waehlt ? 'label' : 'div', '', 'kalname');
      if (waehlt) { const c = el('input'); c.type = 'checkbox'; c.checked = sichtbar(k); c.style.accentColor = ton(k.farbe); c.onchange = () => setze([k], c.checked); l.append(c); }
      l.append(el('span', k.name + (k.gesperrt ? ' (gesperrt)' : '')));
      const f = kalenderFarbe(k), mehr = el('button', '⋯', 'rund mehrKnopf'); mehr.type = 'button'; mehr.setAttribute('aria-label', 'Einstellungen für ' + k.name); mehr.onclick = () => zeigeKalenderEins(k);
      const ohne = Object.keys(SICHTEN).filter(a => (k.ohne || []).includes(a)).map(a => SICHTEN[a]);
      if (ohne.length && !waehlt) l.lastChild.append(el('small', ohne.length === 5 ? 'in keiner Ansicht' : 'nicht in ' + ohne.join(', '), 'leise'));
      z.append(...(waehlt ? [l, f] : [f, l, mehr])); raus.push(z);
    });
  });
  if (!waehlt && !ein.kalender.some(sichtbar)) raus.push(el('p', 'Hier ist noch kein Kalender ausgewählt.', 'leise'));
  $('kalenderListe').replaceChildren(...raus);
  $('gruppenListe').replaceChildren(...(ein.gruppen.length ? ein.gruppen.map(g => {
    const b = el('button', '', 'zeile'); b.type = 'button'; b.append(punkt(g.farbe), g.name); b.onclick = () => zeigeGruppe(g); return b;
  }) : [el('p', 'Zum Beispiel für ein Projekt: Alle Termine bekommen dieselbe Farbe.', 'leise')]));
}

/* ---------- Gruppen ---------- */

/** geburtstage: true = Vorschlag für eine Gruppe, die ans Gratulieren erinnert. */
function zeigeGruppe(g, geburtstage) {
  const neu = !g, form = el('form'), name = el('input'), worte = el('input'), feld = (text, ...i) => { const l = el('label'); l.append(el('span', text), ...i); return l; };
  g = g || (geburtstage ? { name: 'Geburtstage', farbe: PALETTE[11][1], worte: ['Geburtstag', 'Birthday'], kalender: [] } : { name: '', farbe: PALETTE[14][1], worte: [], kalender: [] });
  const grat = el('label', '', 'wahl an'), gratAn = el('input'); gratAn.type = 'checkbox'; gratAn.checked = !!(geburtstage || g.gratulieren); grat.append(gratAn, el('span', 'Ans Gratulieren erinnern'));
  let farbe = g.farbe;
  name.type = worte.type = 'text'; name.required = true; name.value = g.name; worte.value = g.worte.join(', '); worte.placeholder = 'zum Beispiel Probe, Aufführung';
  const wahlen = ein.kalender.filter(k => k.art === 'geteilt').map(k => { const l = el('label', '', 'wahl'), c = el('input'); c.type = 'checkbox'; c.checked = g.kalender.includes(k.id); l.append(c, punkt(k.farbe), k.name); return { k, c, l }; });
  const wo = el('fieldset'); wo.append(el('legend', 'Neue Termine dieser Gruppe auch eintragen in (Vorschlag)'), ...wahlen.map(h => h.l));
  const s = el('button', 'Gruppe speichern', 'haupt');
  form.append(feld('Name', name), feld('Farbe', farbFeld(farbe, 'Farbe der Gruppe', f => { farbe = f; })), feld('Stichwörter, mit Komma getrennt (freiwillig)', worte),
    el('p', 'Termine mit einem dieser Wörter im Namen gehören automatisch dazu. Im Termin kannst du die Gruppe auch selbst wählen.', 'leise'),
    grat, el('p', 'Für Geburtstage: Ab dem Tag steht der Name oben in der App, bis du ihn abhakst.', 'leise'), wo, s);
  form.onsubmit = e => {
    e.preventDefault();
    ruf('gruppeSpeichern', [{ id: g.id, name: name.value, farbe, worte: worte.value.split(','), kalender: wahlen.filter(h => h.c.checked).map(h => h.k.id), gratulieren: gratAn.checked }],
      r => {
        ein.gruppen = r; zeigeKalender(); zeichne(); $('verwaltung').close(); lade();
        if (gratAn.checked && !r.some(x => x.gratulieren)) melde('Gespeichert, aber noch ohne Erinnerung. Dafür braucht es die neueste Version vom Skript.', true); else melde('Gruppe ist gespeichert.');
      }, 'Wird gespeichert …');
  };
  if (!neu) {
    const w = el('button', 'Gruppe löschen', 'gefahr voll abstand'); w.type = 'button';
    w.onclick = () => { if (confirm('Die Gruppe „' + g.name + '“ löschen? Die Termine bleiben und bekommen wieder ihre Kalenderfarbe.')) ruf('gruppeLoeschen', [g.id], r => { ein.gruppen = r; zeigeKalender(); zeichne(); $('verwaltung').close(); }); };
    form.append(w);
  }
  $('gruppe').replaceChildren(form);
  zeigeBereich('gruppe', neu ? 'Neue Gruppe' : g.name);
}
$('neueGruppe').onclick = () => { if (ein) zeigeGruppe(); };
$('geburtstage').onclick = () => { if (ein) zeigeGruppe(ein.gruppen.find(g => /geburtstag/i.test(g.name)), true); };

/* ---------- Eingang ---------- */

let eingang = { termine: [], fehler: [] };
async function ladeEingang() {
  const z = zugang;
  try { const r = await frage('eingangLaden', []); if (z === zugang) { eingang = r; zeigeEingang(); } } catch (f) { /* beim nächsten Mal */ }
}
function zeigeEingang() {
  const mein = ein.kalender.filter(k => k.art === 'mein'), teile = eingang.termine.map(t => {
    const e = el('div', '', 'eintrag'), r = el('div', '', 'reihe abstand'), nein = el('button', 'Nein');
    const antworte = w => ruf('eingangAntworten', [t.kal, t.ev, w], x => { eingang = x; zeigeEingang(); if (w) { veraltet(); frischeStand(); melde('Verknüpft.'); } }, w ? 'Wird verknüpft …' : '');
    e.append(el('h3', t.name || '(ohne Namen)'), el('div', t.uhr + (t.serie ? ', Serie' : ''), 'leise'), el('div', t.kalender + ' · von ' + t.wem, 'leise'), el('div', 'Verknüpfen in:', 'abstand'));
    mein.forEach(k => { const b = el('button'); b.type = 'button'; b.append(punkt(k.farbe), k.name); b.onclick = () => antworte(k.kuerzel); r.append(b); });
    nein.type = 'button'; nein.onclick = () => antworte(''); r.append(nein); e.append(r);
    return e;
  });
  if (eingang.fehler.length) teile.push(el('p', 'Nicht gelesen werden konnte: ' + eingang.fehler.join(', '), 'leise'));
  const fragen = stand ? stand.fragen.length + stand.loeschfragen.length + (stand.verschwunden || []).length + (stand.vorschlaege || []).length : 0, n = fragen + eingang.termine.length;
  if (!n && !(stand && stand.hinweise.length)) teile.push(el('p', 'Alles erledigt. Neue Termine von anderen erscheinen hier.', 'leise'));
  $('eingangListe').replaceChildren(...teile);
  $('zahl').hidden = !n; $('zahl').textContent = n;
  $('eingangKnopf').setAttribute('aria-label', n ? 'Eingang, ' + n + ' offen' : 'Eingang');
}
function zeigeEingangWahl() {
  $('eingangWahl').replaceChildren(...ein.kalender.filter(k => k.art === 'geteilt').map(k => {
    const l = el('label', '', 'zeilewahl'), s = el('select'), t = el('span');
    [['ja', 'Im Eingang fragen'], ['nein', 'Nichts tun']].forEach(([w, n]) => { const o = el('option', n); o.value = w; s.append(o); });
    s.value = k.eingang ? 'ja' : 'nein';
    s.onchange = () => ruf('eingangSetzen', [k.id, s.value === 'ja'], () => { k.eingang = s.value === 'ja'; melde('Gespeichert.'); ladeEingang(); }, 'Wird gespeichert …');
    t.append(punkt(k.farbe), k.name); l.append(t, s); return l;
  }));
}

/* ---------- Verwaltung ---------- */

const BEREICHE = { kalenderEins: 'Kalender', mehr: 'Einstellungen', eingang: 'Eingang', einstellungen: 'Neue Termine von anderen', gruppe: 'Gruppe', liste: 'Verknüpfte Termine', doppelte: 'Doppelte Termine', personen: 'Wer sieht was', kuerzel: 'Kürzel ändern' };
let ausMehr = false; // kam man aus den Einstellungen? Dann führt der Knopf oben links dorthin zurück
function zeigeBereich(name, titelText) {
  ausMehr = name !== 'mehr' && $('verwaltung').open && (ausMehr || !$('mehr').hidden);
  $('verwaltungZu').textContent = ausMehr ? '‹' : '✕'; $('verwaltungZu').setAttribute('aria-label', ausMehr ? 'Zurück zu den Einstellungen' : 'Schließen');
  Object.keys(BEREICHE).forEach(x => { $(x).hidden = x !== name; });
  $('verwaltungTitel').textContent = titelText || BEREICHE[name];
  if (!breit()) zeigeSeite(false);
  melde('');
  if (!$('verwaltung').open) $('verwaltung').showModal();
  document.querySelector('#verwaltung .finhalt').scrollTop = 0;
}
document.querySelectorAll('[data-bereich]').forEach(b => b.onclick = () => {
  if (!ein) return;
  if (b.dataset.bereich === 'einstellungen') zeigeEingangWahl();
  zeigeBereich(b.dataset.bereich);
  if (b.dataset.bereich === 'personen' && !personen) ruf('werSiehtWas', [], r => { personen = r; zeigePersonen(); });
});
$('eingangKnopf').onclick = () => { if (ein) { zeigeEingang(); zeigeBereich('eingang'); } };
$('verwaltungZu').onclick = () => { if (beschaeftigt) return; if (ausMehr) zeigeBereich('mehr'); else $('verwaltung').close(); };
$('einstellungsRad').onclick = () => { if (ein) zeigeBereich('mehr'); };
$('verwaltung').oncancel = e => { if (beschaeftigt) e.preventDefault(); };
$('verwaltung').onclick = e => { if (e.target === $('verwaltung') && !beschaeftigt) $('verwaltung').close(); };
document.querySelectorAll('[name=sicht]').forEach(r => r.onchange = () => { sicht = r.value; if (personen) zeigePersonen(); });
$('kuerzelForm').onsubmit = e => {
  e.preventDefault();
  const neu = {};
  $('kuerzelListe').querySelectorAll('input').forEach(i => { neu[i.dataset.alt] = i.value; });
  ruf('kuerzelSpeichern', [neu], async d => { zeigeAlles(d); melde('Kürzel sind gespeichert.'); const e2 = await frage('einstellungenLaden', []); if (zugang) { ein = e2; zeigeKalender(); } }, 'Wird gespeichert …');
};
$('abgleich').onclick = () => ruf('jetztAbgleichen', [], d => { zeigeListe(d); veraltet(); }, 'Wird abgeglichen …');

/** Verknüpfte Termine abgleichen, dann alles leise neu laden. */
async function aktualisieren() {
  const z = zugang;
  laeuft++; zeigeArbeit();
  try { const d = await frage('jetztAbgleichen', []); if (z === zugang) zeigeListe(d); }
  catch (f) { if (z === zugang) melde('Das hat nicht geklappt: ' + f.message, true); }
  laeuft--; zeigeArbeit();
  if (z === zugang && z) { veraltet(); ladeEingang(); }
}
$('neuLaden').onclick = () => { $('verwaltung').close(); aktualisieren(); };

/* ---------- Öffnen und Trennen ---------- */

let wegSeit = 0;
function zeigeStart(text) {
  $('app').hidden = true; $('start').hidden = false;
  $('einrichten').hidden = Tresor.altDa(); $('entsperren').hidden = !Tresor.altDa();
  $('startMeldung').textContent = text || '';
}
function leeren(text) {
  waehlt = false; zugang = null; ein = stand = personen = null; gruppen = []; eingang = { termine: [], fehler: [] }; stufe++; lager.clear(); haken = new Set(); anker = heute();
  schliesse(true);
  if (zieht) aufraeumen();
  if ($('umfang').open) $('umfang').close();
  if ($('farbwahl').open) $('farbwahl').close();
  if ($('verwaltung').open) $('verwaltung').close();
  ['buehne', 'gratulieren', 'links', 'fragen', 'hinweise', 'gruppen', 'personenListe', 'kalenderListe', 'gruppenListe', 'eingangListe', 'eingangWahl', 'gruppe', 'kuerzelListe'].forEach(id => $(id).replaceChildren());
  $('papierkorb').querySelector('div').replaceChildren();
  $('leiste').hidden = true; $('zahl').hidden = true; $('titel').textContent = '';
  melde(''); zeigeStart(text);
}
async function oeffnen(z) {
  zugang = z;
  ['passwort', 'eSchluessel', 'eLink'].forEach(id => { $(id).value = ''; });
  $('start').hidden = true; $('app').hidden = false;
  zeigeSeite(breit());
  melde('Wird geladen …', true);
  laeuft++; zeigeArbeit();
  try {
    const e = await frage('einstellungenLaden', []);
    if (zugang !== z) return;
    ein = e; setzeHaken(e.gratuliert); melde('');
    zeigeKalender(); zeichne(); zeigeMiniMonat();
    const [d] = await Promise.all([frage('seiteLaden', []), lade()]);
    if (zugang !== z) return;
    zeigeAlles(d); aktualisieren();
  } catch (f) { if (zugang === z) { melde(''); $('buehne').replaceChildren(el('p', 'Das hat nicht geklappt: ' + f.message, 'leer')); } }
  finally { laeuft--; zeigeArbeit(); }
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
    await frage('seiteLaden', [], z);
    await Tresor.speichern(z);
    oeffnen(z);
  });
};
$('entsperren').onsubmit = e => {
  e.preventDefault();
  mitStart(e.target.querySelector('button'), 'Wird geöffnet …', async () => { const z = await Tresor.altOeffnen($('passwort').value); await Tresor.speichern(z); oeffnen(z); });
};
const vergiss = async () => { if (confirm('Die Verbindung auf diesem Gerät löschen? Deine Termine und Verknüpfungen bleiben. Zum Verbinden brauchst du wieder den Link und einen Schlüssel.')) { try { await Tresor.loeschen(); } catch (f) { melde('Das hat nicht geklappt: ' + f.message, true); return; } delete wahl.meine; merkeWahl(); leeren(); } };
$('vergessen').onclick = $('trennen').onclick = vergiss;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { wegSeit = Date.now(); return; }
  if (zugang && !ein && !laeuft) { oeffnen(zugang); return; } // beim Start offline gewesen
  if (!zugang || !wegSeit || !ein || $('fenster').open || $('verwaltung').open) return;
  const weg = Date.now() - wegSeit;
  if (weg > 10 * 6e4) zeigeAnsicht(wahl.ansicht, heute()); // nach längerer Pause wieder bei heute anfangen
  if (weg > 6e4) aktualisieren();
});
(async () => {
  let z = null, text = '';
  try { z = await Tresor.laden(); } catch (f) { text = 'Die gespeicherte Verbindung konnte nicht gelesen werden. Bitte öffne die App neu oder verbinde sie noch einmal.'; }
  if (z) oeffnen(z); else zeigeStart(text);
})();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

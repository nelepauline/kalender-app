// Fenster zum Anlegen und Bearbeiten eines Termins
let fensterNr = 0;

function oeffneNeu(v) {
  const von = v.von || alsUhr(Math.min(1380, (Math.floor(jetzt() / 60) + 1) * 60));
  const tag = v.tag || anker, ende = Math.min(1435, minuten(von) + 60), mein = ein.kalender.filter(k => k.art === 'mein');
  if (!mein.length) { melde('Es gibt keinen eigenen Kalender mehr, in den der Termin kann.', true); return; }
  baueFenster({ neu: true, name: '', ort: '', notizen: '', ganztags: !!v.ganztags, tag, bisTag: tag, von, bis: alsUhr(ende), darf: true, eigen: true, mein: mein[0].kuerzel, teile: [], gruppe: '' });
}
async function oeffneTermin(t) {
  const nr = ++fensterNr, warten = el('p', 'Wird geladen …', 'leise'), fuer = zugang;
  const hier = { t, id: t.kal, name: t.k.name, farbe: t.k.farbe };
  rahmen(t.name, null, [stehtIn(hier, []), warten]);
  try {
    const i = await frage('terminInfo', [t.kal, t.ev]);
    if (nr === fensterNr && fuer === zugang && $('fenster').open) baueFenster(i, hier);
  } catch (f) { if (nr === fensterNr) warten.textContent = f.message; }
}
function rahmen(titelText, speichern, teile) {
  const f = $('fenster'), kopf = el('div', '', 'fkopf'), zu = el('button', '✕', 'rund'), m = el('p', '', 'meldung'), inhalt = el('div', '', 'finhalt'), t = el('h2', titelText);
  t.id = 'fensterTitel'; zu.type = 'button'; zu.setAttribute('aria-label', 'Schließen');
  zu.onclick = () => schliesse();
  kopf.append(zu, t); if (speichern) kopf.append(speichern);
  m.setAttribute('role', 'status'); inhalt.append(m, ...teile);
  f.replaceChildren(kopf, inhalt);
  if (!f.open) f.showModal();
}
let geaendert = () => false;
function schliesse(sofort) {
  if (beschaeftigt && !sofort) return;
  if (!sofort && geaendert() && !confirm('Deine Änderungen sind noch nicht gespeichert. Trotzdem schließen?')) return;
  geaendert = () => false; fensterNr++;
  $('fenster').close(); $('fenster').replaceChildren();
}
$('fenster').oncancel = e => { e.preventDefault(); schliesse(); };
$('fenster').onclick = e => { if (e.target === $('fenster')) schliesse(); }; // Tippen neben das Fenster

function punkt(farbe) { const i = el('i', '', 'punkt'); i.style.background = ton(farbe); return i; }

/** Zeigt, in welchem Kalender der angetippte Termin steht und mit welchen er verknüpft ist. */
function stehtIn(hier, teile) {
  const box = el('div', '', 'stehtin'), zeile = (text, liste) => {
    const z = el('div'); z.append(el('span', text, 'leise'));
    liste.forEach(k => { const s = el('span', '', 'kalname'); s.append(punkt(k.farbe), k.name); z.append(s); });
    box.append(z);
  };
  const andere = teile.map(x => { const k = ein.kalender.find(y => y.kuerzel && y.kuerzel === x.kuerzel); return { id: k && k.id, name: x.kalender, farbe: k ? k.farbe : 'var(--leise)' }; })
    .filter(k => k.id ? k.id !== hier.id : k.name !== hier.name);
  zeile('Kalender:', [hier]);
  if (andere.length) zeile('Auch in:', andere);
  return box;
}

function baueFenster(t, hier) {
  const feld = (text, wert, lang) => {
    const l = el('label'), i = el(lang ? 'textarea' : 'input');
    if (lang) i.rows = 3; else i.type = 'text';
    i.value = wert; i.disabled = !t.darf; l.append(el('span', text), i); return [l, i];
  };
  const block = (text, ...inhalt) => { const f = el('fieldset'); f.append(el('legend', text), ...inhalt); return f; };
  const [lName, name] = feld('Name', t.name), [lOrt, ort] = feld('Ort', t.ort), [lNotiz, notiz] = feld('Notizen', t.notizen, true);
  lName.className = 'nurname'; name.className = 'titelfeld'; name.placeholder = 'Name';
  let beiTag = () => {};
  const zeit = zeitWahl(t, !t.darf, () => beiTag()), teile = [lName, zeit.box], mein = ein.kalender.filter(k => k.art === 'mein'), geteilt = ein.kalender.filter(k => k.art === 'geteilt');
  if (hier) teile.splice(1, 0, stehtIn(hier, t.teile));
  if (hier && hier.t.grat) { // Geburtstag: gleich hier abhaken
    const l = el('label', '', 'wahl an'), c = el('input'); c.type = 'checkbox'; c.checked = gratuliert(hier.t); c.onchange = () => gratuliere(hier.t, c.checked);
    l.append(c, el('span', 'Gratuliert')); teile.splice(2, 0, l);
  }
  if (t.serie) teile.push(el('p', t.darf ? (ein.umfang ? 'Termin einer Serie: Bei Name, Zeit, Ort und Notizen fragt die App beim Speichern, ob nur dieser Termin oder die ganze Serie gemeint ist. Alles andere gilt immer für die ganze Serie.' : 'Termin einer Serie: Eine neue Zeit gilt nur für diesen Tag. Alles andere gilt für die ganze Serie.') + (t.teile.some(x => x.fremd) ? ' Die Wiederholung kann nur ändern, wer das Original erstellt hat.' : '') : 'Termin einer Serie', 'leise'));

  // Wiederholen. Bei einem Original von jemand anderem kann nur diese Person die Serie ändern.
  const fremdes = !t.neu && t.teile.some(x => x.fremd), oft = t.neu ? wiederholWahl(zeit) : t.darf && t.regel !== undefined && !fremdes ? wiederholWahl(zeit, t.regel) : null;
  if (oft) { beiTag = oft.zeige; teile.push(oft.box); }

  // Gruppe
  const gruppe = el('select');
  if (t.darf) {
    const o = (w, n) => { const x = el('option', n); x.value = w; gruppe.append(x); };
    const auto = () => { const g = gruppeFuer(name.value, ''); gruppe.options[0].textContent = g ? 'Automatisch: ' + g.name : 'Automatisch (nach Namen)'; };
    o('', ''); o('keine', 'Keine Gruppe'); ein.gruppen.forEach(g => o(g.id, g.name));
    gruppe.value = t.gruppe || ''; if (gruppe.selectedIndex < 0) gruppe.value = '';
    auto(); name.addEventListener('input', auto);
    const l = el('label'); l.append(el('span', 'Gruppe'), gruppe);
    if (ein.gruppen.length) teile.push(l);
  }

  // Mein Kalender
  const hauptKnopf = {};
  let haupt = t.mein;
  if (t.eigen) {
    const r = el('div', '', 'auswahl');
    mein.forEach(k => {
      const l = el('label', '', 'pille'), c = el('input'); c.type = 'radio'; c.name = 'haupt'; c.value = k.kuerzel; c.checked = k.kuerzel === haupt;
      c.onchange = () => { haupt = k.kuerzel; }; hauptKnopf[k.kuerzel] = c;
      l.append(c, punkt(k.farbe), k.name); r.append(l);
    });
    teile.push(block('Mein Kalender', r));
  }

  // Auch eintragen in
  const kopien = [], notizWahl = el('label', '', 'wahl an'), notizAn = el('input');
  notizAn.type = 'checkbox'; notizAn.checked = !t.ohneNotizen; notizWahl.append(notizAn, el('span', 'Notizen mitteilen'));
  if (t.eigen && geteilt.length) {
    const r = el('div');
    geteilt.forEach(k => {
      const da = t.teile.find(x => x.kuerzel === k.kuerzel && !x.haupt), box = el('div', '', 'kopie'), l = el('label', '', 'wahl an'), c = el('input'), n = el('input');
      c.type = 'checkbox'; c.checked = !!da; n.type = 'text'; n.placeholder = 'Anderer Name (leer = gleicher Name)'; n.setAttribute('aria-label', 'Anderer Name in ' + k.name);
      n.value = da && da.name !== t.name ? da.name : '';
      l.append(c, punkt(k.farbe), el('span', k.name)); box.append(l);
      if (da && da.fremd) { c.disabled = true; box.append(el('p', 'Original von jemand anderem', 'leise')); }
      else {
        const zeige = () => { n.hidden = !c.checked; notizWahl.hidden = !kopien.some(x => x.c.checked); };
        c.onchange = zeige; box.append(n); kopien.push({ k, c, n }); n.hidden = !c.checked;
      }
      r.append(box);
    });
    notizWahl.hidden = !t.teile.some(x => !x.haupt);
    teile.push(block('Auch eintragen in', r, notizWahl));
  }
  gruppe.onchange = () => { // Gruppe schlägt beim Anlegen ihre Kalender vor
    const g = t.neu && ein.gruppen.find(x => x.id === gruppe.value);
    if (g) kopien.forEach(x => { if (g.kalender.includes(x.k.id) && !x.c.checked) { x.c.checked = true; x.c.onchange(); } });
  };
  teile.push(lOrt, lNotiz);

  // Termine von anderen
  if (!t.eigen) {
    const s = el('div', '', 'hinweis');
    if (t.gesperrt) s.append(el('p', 'Dieser Kalender ist gesperrt. Die App zeigt ihn nur an und ändert nie etwas.'));
    else {
      s.append(el('p', (t.darf ? 'Dieser Termin steht nur in „' + t.teile[0].kalender + '“.' : 'Diesen Termin kannst du hier nicht ändern' + (t.von_wem ? ' (von ' + t.von_wem + ')' : '') + '.') + ' Übernimm ihn, dann steht er verknüpft in deinem Kalender:'));
      const r = el('div', '', 'reihe');
      mein.forEach(k => { const b = el('button'); b.type = 'button'; b.append(punkt(k.farbe), k.name); b.onclick = () => ruf('uebernehmen', [t.kal, t.ev, k.kuerzel], i => { baueFenster(i, hier); melde('Übernommen.'); veraltet(); }, 'Wird übernommen …'); r.append(b); });
      s.append(r);
    }
    teile.push(s);
  }

  // Nur das senden, was sich geändert hat
  const zeitVorher = zeit.lesen(), kopienJetzt = () => kopien.filter(x => x.c.checked).map(x => ({ kuerzel: x.k.kuerzel, name: x.n.value.trim() })), kopienVorher = JSON.stringify(kopienJetzt());
  const aenderung = () => {
    const d = {}, z = zeit.lesen(), v = zeitVorher;
    if (name.value !== t.name) d.name = name.value;
    if (ort.value !== t.ort) d.ort = ort.value;
    if (notiz.value !== t.notizen) d.notizen = notiz.value;
    if (z.ganztags !== v.ganztags || z.tag !== v.tag || z.bisTag !== v.bisTag || (!z.ganztags && (z.von !== v.von || z.bis !== v.bis))) d.zeit = { ganztags: z.ganztags, tag: z.tag, bisTag: z.bisTag, von: z.von, bis: z.bis };
    if (haupt !== t.mein) d.haupt = haupt;
    if (oft && !t.neu && oft.geaendert()) d.wiederholung = oft.lesen();
    if (gruppe.options.length && gruppe.value !== (t.gruppe || '')) d.gruppe = gruppe.value;
    if (JSON.stringify(kopienJetzt()) !== kopienVorher) d.kopien = kopienJetzt();
    if (kopienJetzt().length && notizAn.checked === !!t.ohneNotizen) d.ohneNotizen = !notizAn.checked;
    return d;
  };
  geaendert = () => t.darf && Object.keys(aenderung()).some(k => !t.neu || k === 'name' || k === 'notizen' || k === 'ort');

  let s = null;
  if (t.darf) {
    s = el('button', 'Speichern', 'haupt'); s.type = 'button';
    s.onclick = async () => {
      const fertig = text => r => { schliesse(true); const f = r.fehlt || []; melde(f.length ? text + ' Nur in „' + f.join('“ und „') + '“ nicht: Den Kalender gibt es nicht mehr.' : text, !!f.length); veraltet(); frischeStand(); };
      const z = zeit.lesen();
      if (!name.value.trim()) { melde('Bitte einen Namen eingeben.', true); name.focus(); return; }
      if (oft && oft.fehler()) { melde(oft.fehler(), true); return; }
      if (t.neu) {
        const f = Object.assign({}, z, { name: name.value, ort: ort.value, notizen: notiz.value, haupt, kopien: kopienJetzt(), ohneNotizen: !notizAn.checked, gruppe: gruppe.value }, oft.lesen());
        ruf('terminNeu', [f], fertig('Termin ist eingetragen.'), 'Wird eingetragen …');
      } else {
        const d = aenderung();
        if (!Object.keys(d).length) return schliesse(true);
        if (d.wiederholung && t.serie && d.zeit && !ein.umfang) { melde('Bitte speichere zuerst die neue Zeit und dann die Wiederholung.', true); return; }
        if (d.wiederholung && t.serie && !d.wiederholung.wiederholen && !confirm('Die Wiederholung entfernen? Es bleibt nur der erste Termin am ' + schreibTag(t.regel.start, { day: 'numeric', month: 'long', year: 'numeric' }) + '. Alle anderen Termine dieser Serie verschwinden' + (t.link ? ', auch in den verknüpften Kalendern.' : '.'))) return;
        if (t.serie && ein.umfang && ['name', 'ort', 'notizen', 'zeit'].some(k => d[k] !== undefined)) {
          d.umfang = d.wiederholung ? 'alle' : await fragUmfang('Was möchtest du ändern?' + (d.zeit ? ' ' + ALLE_HINWEIS : ''));
          if (!d.umfang) return;
        }
        ruf('terminSpeichern', [t.kal, t.ev, d], fertig('Gespeichert.'), 'Wird gespeichert …');
      }
    };
  }
  if (t.darf && !t.neu) {
    const weg = (text, frageText, einzeln) => {
      const b = el('button', text, 'gefahr voll'); b.type = 'button';
      b.onclick = () => { if (confirm(frageText)) ruf('terminLoeschen', [t.kal, t.ev, einzeln], d => { schliesse(true); zeigeListe(d); melde('Gelöscht.'); veraltet(); }, 'Wird gelöscht …'); };
      teile.push(b);
    };
    const ueberall = t.link ? ' Das gilt für alle verknüpften Kalender.' : '', zurueck = t.link ? ' Du findest ihn danach unter „Verknüpfte Termine“, „Zuletzt gelöscht“.' : ' In der App kannst du das nicht rückgängig machen.';
    if (t.serie) weg('Nur diesen Tag löschen', 'Nur diesen einen Termin löschen?' + ueberall, true);
    weg(t.serie ? 'Ganze Serie löschen' : 'Termin löschen', (t.serie ? 'Die ganze Serie löschen?' : 'Diesen Termin löschen?') + ueberall + zurueck, false);
  }
  rahmen(t.neu ? 'Neuer Termin' : t.darf ? 'Termin bearbeiten' : 'Termin', s, teile);
  if (t.neu && matchMedia('(hover: hover)').matches) name.focus();
}
$('plus').onclick = $('plusUnten').onclick = $('plusSeite').onclick = () => { if (ein) oeffneNeu({}); };

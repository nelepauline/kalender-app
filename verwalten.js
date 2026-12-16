// Verwaltung: offene Fragen, verknüpfte Termine, Doppelte, Kürzel und Personen
const ROLLEN = { owner: 'darf alles, auch teilen', writer: 'darf ändern', writerWithoutPrivateAccess: 'darf ändern', reader: 'darf ansehen', freeBusyReader: 'sieht nur, wann belegt ist' };
let personen = null, sicht = 'kalender';

const mitNeu = d => { zeigeListe(d); veraltet(); };

/** Antwort zu einem gelöschten Kalender, in kleinen Paketen, damit Google nicht abbricht. */
function kalenderWeg(v, was, ziel) {
  let fertig = 0;
  const weiter = () => ruf('kalenderWeg', [v.id, was, ziel || ''], r => {
    fertig += r.fertig;
    if (r.rest && r.fertig) return weiter();
    mitNeu(r.stand);
    melde(r.wiederDa ? '„' + v.name + '“ ist wieder da. Es wurde nichts geändert.' : r.rest ? 'Nicht alles hat geklappt: ' + r.fehler.join('; ') : '„' + v.name + '“ ist aus der App genommen.', true);
  }, v.originale ? fertig + ' von ' + v.originale + ' Terminen erledigt …' : 'Wird aus der App genommen …');
  weiter();
}
function kalenderFrage(v) {
  const s = el('section', '', 'frage'), r = el('div', '', 'reihe'), knopf = (text, tun) => { const b = el('button', text); b.type = 'button'; b.onclick = tun; r.append(b); };
  s.append(el('h2', 'Den Kalender „' + v.name + '“ gibt es nicht mehr'), el('p', 'Er wurde gelöscht oder ist für dich nicht mehr freigegeben.'));
  if (v.eigen && !v.ziele.length) { s.append(el('p', 'Die App braucht mindestens einen eigenen Kalender. Darum kannst du ihn hier nicht herausnehmen.')); return s; }
  if (!v.originale) {
    s.append(el('p', 'Deine Termine in den anderen Kalendern bleiben stehen.'));
    knopf('Aus der App nehmen', () => kalenderWeg(v, 'raus'));
  } else {
    const n = v.originale === 1 ? '1 verknüpfter Termin hatte' : v.originale + ' verknüpfte Termine hatten';
    s.append(el('p', n + ' dort das Original. Die Kopien in den geteilten Kalendern stehen noch. Was soll damit passieren?'));
    v.ziele.forEach(z => knopf('Originale neu in „' + z.name + '“ anlegen', () => kalenderWeg(v, 'holen', z.kuerzel)));
    knopf('Kopien stehen lassen, nicht mehr verknüpfen', () => kalenderWeg(v, 'behalten'));
    knopf('Kopien auch löschen', () => { if (confirm('Die Kopien von ' + (v.originale === 1 ? '1 Termin' : v.originale + ' Terminen') + ' in den geteilten Kalendern löschen? Auch die anderen sehen sie dann nicht mehr. In der App kannst du das nicht rückgängig machen. Termine von anderen bleiben.')) kalenderWeg(v, 'loeschen'); });
  }
  s.append(r); return s;
}

/** Jemand anderes hat verschoben: Du wählst, in welchen Kalendern die neue Zeit auch gelten soll. */
function verschobenFrage(v) {
  const s = el('section', '', 'frage'), r = el('div', '', 'reihe'), ja = el('button', 'In den markierten verschieben'), nein = el('button', 'Nichts ändern'), wahl = [];
  s.append(el('h2', '„' + v.name + '“ wurde in „' + v.wo + '“ verschoben'),
    el('p', 'Alt: ' + v.alt), el('p', 'Neu: ' + v.neu + (v.serie ? ' (ganze Serie)' : v.einzeln ? ' (nur dieser Termin der Serie)' : '')), el('p', 'Wo soll die neue Zeit auch gelten?'));
  const pruefe = () => { ja.disabled = !wahl.some(([, c]) => c.checked); };
  v.ziele.forEach(z => {
    const l = el('label', '', 'wahl'), c = el('input'), k = ein && ein.kalender.find(x => x.id === z.kal);
    c.type = 'checkbox'; c.checked = !z.von && !z.nurHand; c.onchange = pruefe; wahl.push([z.kal, c]);
    l.append(c); if (k) l.append(punkt(k.farbe));
    l.append(el('span', z.name + (z.von ? ' (Original von ' + z.von + ')' : ''))); s.append(l);
  });
  const antworte = nur => ruf('vorschlagBeantworten', [v.id, v.kal, v.start, nur], d => {
    mitNeu(d);
    melde(d.inzwischen ? 'Der Termin wurde inzwischen noch einmal geändert. Bitte schau noch einmal.' : nur.length ? 'Verschoben.' : 'Es bleibt, wie es ist.', !!d.inzwischen);
  }, 'Wird gespeichert …');
  ja.type = nein.type = 'button';
  ja.onclick = () => antworte(wahl.filter(([, c]) => c.checked).map(([kal]) => kal));
  nein.onclick = () => antworte([]);
  pruefe(); r.append(ja, nein); s.append(r); return s;
}

function zeigeFragen(d) {
  $('fragen').replaceChildren(...(d.verschwunden || []).map(kalenderFrage), ...(d.vorschlaege || []).map(verschobenFrage), ...(d.fragen || []).map(f => {
    const s = el('section', '', 'frage'), r = el('div', '', 'reihe');
    s.append(el('h2', 'Du verschiebst einen Termin, den ' + f.wer + ' erstellt hat'), el('p', '„' + f.name + '“: von ' + f.alt + ' auf ' + f.neu));
    if (!f.darfAlle) s.append(el('p', 'Das Original liegt in einem gesperrten Kalender und bleibt, wie es ist.'));
    [f.darfAlle && ['alle', 'Für alle verschieben'], ['meine', 'Nur bei mir verschieben'], ['zurueck', 'Rückgängig machen']].filter(Boolean).forEach(a => {
      const b = el('button', a[1]); b.onclick = () => ruf('frageBeantworten', [f.id, a[0]], mitNeu); r.append(b);
    });
    s.append(r); return s;
  }), ...(d.loeschfragen || []).map(f => {
    const s = el('section', '', 'frage'), r = el('div', '', 'reihe');
    s.append(el('h2', '„' + f.name + '“ wurde in ' + f.wo + ' gelöscht'), el('p', f.uhr + (f.serie ? ', ganze Serie' : f.start ? ', nur dieser Termin der Serie' : '')));
    if (f.von) s.append(el('p', 'Das war das Original von ' + f.von + '.'));
    s.append(el('p', 'Er steht noch in: ' + f.noch));
    [['alle', 'Überall löschen'], ['dort', f.von ? 'Meinen behalten' : 'Nur dort löschen']].forEach(a => {
      const b = el('button', a[1]); b.onclick = () => ruf('loeschfrageBeantworten', [f.id, f.start, a[0]], mitNeu); r.append(b);
    });
    s.append(r); return s;
  }));
}

function zeigeListe(d) {
  stand = d; setzeHaken(d.gratuliert);
  if (ein) zeichne();
  zeigeFragen(d);
  if (ein) { zeigeEingang(); pruefeKalender(d); }
  const h = $('hinweise');
  h.hidden = !d.hinweise.length;
  h.replaceChildren(el('h2', 'Hinweise'), ...d.hinweise.map(x => el('p', x.wann + ': ' + x.text)));
  if (d.wartetAufLoeschen) {
    const b = el('button', 'Kopien wirklich löschen');
    b.onclick = () => { if (confirm('Die Kopien der verschwundenen Termine in den geteilten Kalendern löschen?')) ruf('loeschenBestaetigen', [], mitNeu); };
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
    b.onclick = () => ruf('wiederherstellen', [p.id], r => { mitNeu(r); melde('„' + p.name + '“ ist wieder da.', true);  }, 'Wird wiederhergestellt …');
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
        b.onclick = () => { const n = prompt('Name in „' + t.kalender + '“', t.name); if (n && n.trim()) ruf('teilUmbenennen', [l.id, t.nr, n], mitNeu); };
        z.append(b);
      }
      e.append(z);
    });
    if (l.teile.length > 1) {
      const n = el('label', '', 'wahl'), c = el('input');
      c.type = 'checkbox'; c.checked = !l.ohneNotizen;
      c.onchange = () => ruf('notizenTeilen', [l.id, c.checked], zeigeListe);
      const los = el('button', 'Verknüpfung lösen');
      los.onclick = () => { if (confirm('Verknüpfung lösen? Alle Termine bleiben stehen, gehen aber nicht mehr zusammen mit.')) ruf('linkLoesen', [l.id], mitNeu); };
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

/** Zwei Knöpfe: alles in liste markieren oder alles abwählen. */
function alleKnoepfe(liste, wort) {
  const r = el('div', '', 'reihe abstand');
  [['markieren', true], ['abwählen', false]].forEach(([text, an]) => {
    const b = el('button', wort + ' ' + text, 'klein'); b.type = 'button';
    b.onclick = () => { liste.forEach(g => g.setze(an)); zaehle(); };
    r.append(b);
  });
  return r;
}

function zeigeDoppelte(d) {
  gruppen = d.gruppen.map(g => Object.assign(g, { zeitVon: null }));
  const raus = [];
  if (d.fehler.length) raus.push(el('p', 'Nicht gelesen werden konnte: ' + d.fehler.join(', '), 'leise'));
  if (!gruppen.length) raus.push(el('p', 'Keine doppelten Termine gefunden.', 'leise'));
  if (gruppen.length) raus.push(alleKnoepfe(gruppen, 'Alle'));
  ARTEN.forEach(a => {
    const teil = gruppen.filter(g => g.art === a[0]);
    if (!teil.length) return;
    raus.push(el('h3', a[1] + ' (' + teil.length + ')'), el('p', a[2], 'leise'), alleKnoepfe(teil, 'Diese ' + teil.length));
    teil.forEach(g => {
      const e = el('div', '', 'eintrag'), zeiten = el('label');
      e.append(el('h4', g.haupt.name), el('div', g.haupt.uhr + ' · ' + g.haupt.kalender + (g.haupt.serie ? ' · Serie' : ''), 'leise'));
      const haken = [];
      g.kopien.forEach(k => {
        const l = el('label', '', 'wahl'), c = el('input'), t = el('div');
        c.type = 'checkbox'; c.checked = k.an = k.art === 'gleich';
        haken.push([k, c]);
        c.onchange = () => { k.an = c.checked; neu(); zaehle(); };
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
      };
      g.setze = an => {
        haken.forEach(([k, c]) => { k.an = c.checked = an; });
        if (an && g.zeitVon === null) g.zeitVon = ''; // beim Sammel-Markieren keine Zeit ändern
        neu();
        if (!an) g.zeitVon = null;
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
  if (offen.length) { melde('Bitte wähle noch die richtige Zeit bei „' + offen[0].haupt.name + '“.', true); return; }
  const nur = x => ({ kal: x.kal, id: x.id }), alle = liste.map(g => {
    const k = g.kopien.filter(x => x.an);
    return { haupt: nur(g.haupt), kopien: k.map(nur), zeitVon: k.some(x => x.andereZeit) ? g.zeitVon : '' };
  });
  let fertig = 0; const fehler = [];
  const weiter = () => { // in kleinen Paketen, damit Google nicht abbricht
    if (!alle.length) {
      return suche(() => ruf('seiteLaden', [], d => { zeigeListe(d); melde(fertig + ' verknüpft.' + (fehler.length ? ' Nicht geklappt: ' + fehler.join('; ') : ''), true); veraltet(); }));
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


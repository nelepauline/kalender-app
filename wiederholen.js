// Auswahl „Wiederholen“ beim Anlegen: wie oft, an welchen Tagen und bis wann
const WT = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'], WERKTAGE = WT.slice(0, 5);
const wochentagNr = iso => (alsTag(iso).getUTCDay() + 6) % 7; // 0 = Montag

/** regel: was bei einem Termin schon eingestellt ist (vom Skript), null = wiederholt sich nicht, undefined = neuer Termin. */
function wiederholWahl(zeit, regel) {
  const box = el('div'), oft = el('select'), eigene = el('div', '', 'zwei'), alle = el('input'), einheit = el('select'), tage = el('div', '', 'wochentage'), hinweis = el('p', '', 'leise');
  const ende = el('select'), endeZeile = el('label'), datum = el('div', '', 'block'), knopf = el('button', '', 'feld'), monat = el('div', '', 'monat'), anzahl = el('label'), n = el('input');
  let an = null, bis = '', wunsch = ''; // an = selbst gewählte Wochentage, sonst der Tag des Termins
  const o = (s, wert, text) => { const x = el('option', text); x.value = wert; s.append(x); };
  const feld = (text, ...i) => { const l = el('label'); l.append(el('span', text), ...i); return l; };
  const start = () => regel ? regel.start : zeit.lesen().tag; // bei einer Serie zählt ihr erster Tag
  let fertig = false, vorher = '';
  const art = () => oft.value === 'eigene' ? einheit.value : { werktage: 'woche', zweiwochen: 'woche', monatwt: 'monat', monatende: 'monat' }[oft.value] || oft.value;
  const gewaehlt = () => an || [WT[wochentagNr(start())]];
  const mitTagen = () => art() === 'woche' && oft.value !== 'werktage';

  const zeige = () => {
    const t = start(), tag = +t.slice(8), w = schreibTag(t, { weekday: 'long' }), nter = Math.ceil(tag / 7), alt = fertig ? oft.value : wunsch;
    oft.replaceChildren();
    if (wunsch === 'lassen') o(oft, 'lassen', 'Besondere Regel (bleibt so)');
    o(oft, '', 'Nie'); o(oft, 'tag', 'Jeden Tag'); o(oft, 'werktage', 'Werktage (Mo bis Fr)'); o(oft, 'woche', 'Jede Woche'); o(oft, 'zweiwochen', 'Alle 2 Wochen');
    o(oft, 'monat', 'Jeden Monat am ' + tag + '.'); o(oft, 'monatwt', 'Jeden Monat am ' + (nter > 4 ? 'letzten' : nter + '.') + ' ' + w);
    if (plusTage(t, 1).slice(8) === '01') o(oft, 'monatende', 'Jeden Monat am letzten Tag');
    o(oft, 'jahr', 'Jedes Jahr am ' + schreibTag(t, { day: 'numeric', month: 'long' })); o(oft, 'eigene', 'Eigene Einstellung …');
    oft.value = alt; if (oft.selectedIndex < 0) oft.value = 'monat';
    eigene.hidden = oft.value !== 'eigene'; tage.hidden = !mitTagen();
    tage.childNodes.forEach((b, i) => b.setAttribute('aria-pressed', gewaehlt().includes(WT[i])));
    const mitEnde = oft.value && oft.value !== 'lassen'; endeZeile.hidden = !mitEnde; datum.hidden = !mitEnde || ende.value !== 'datum'; anzahl.hidden = !mitEnde || ende.value !== 'anzahl';
    knopf.textContent = bis ? schreibTag(bis, { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }) : 'Bitte wählen';
    const liste = oft.value === 'werktage' ? WERKTAGE : mitTagen() ? gewaehlt() : null, text = [];
    if (liste) { let e = t; while (!liste.includes(WT[wochentagNr(e)])) e = plusTage(e, 1); if (e !== t) text.push('Der erste Termin ist am ' + schreibTag(e, { weekday: 'long', day: 'numeric', month: 'long' }) + '.'); }
    if (art() === 'monat' && tag > 28 && !['monatwt', 'monatende'].includes(oft.value)) text.push('In Monaten ohne ' + tag + '. fällt der Termin aus.');
    if (regel && fertig && selbst.geaendert()) text.push(oft.value ? 'Das gilt für die ganze Serie seit ' + schreibTag(t, { day: 'numeric', month: 'long', year: 'numeric' }) + ', auch für vergangene Termine.' : 'Dann bleibt nur der erste Termin am ' + schreibTag(t, { day: 'numeric', month: 'long', year: 'numeric' }) + '.');
    hinweis.textContent = text.join(' '); hinweis.hidden = !text.length;
  };
  const zeigeMonat = () => { monat.replaceChildren(monatsFeld(bis || start(), bis, t => { bis = t; monat.hidden = true; zeige(); knopf.focus(); })); monat.hidden = false; };

  TAGE.forEach((name, i) => {
    const b = el('button', name); b.type = 'button'; b.setAttribute('aria-label', ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'][i]);
    b.onclick = () => { const neu = gewaehlt().includes(WT[i]) ? gewaehlt().filter(x => x !== WT[i]) : gewaehlt().concat(WT[i]); if (neu.length) an = neu; zeige(); };
    tage.append(b);
  });
  alle.type = n.type = 'number'; alle.inputMode = n.inputMode = 'numeric'; alle.min = 1; alle.max = 99; alle.value = 1; n.min = 2; n.max = 999; n.value = 10;
  [['tag', 'Tage'], ['woche', 'Wochen'], ['monat', 'Monate'], ['jahr', 'Jahre']].forEach(x => o(einheit, ...x)); einheit.value = 'woche';
  [['', 'Nie'], ['datum', 'An einem Datum'], ['anzahl', 'Nach einer Anzahl']].forEach(x => o(ende, ...x));
  eigene.append(feld('Alle', alle), feld('Einheit', einheit));
  endeZeile.append(el('span', 'Endet'), ende);
  knopf.type = 'button'; monat.hidden = true; datum.append(el('span', 'Letzter Tag'), knopf, monat); anzahl.append(el('span', 'So oft insgesamt'), n);
  oft.onchange = einheit.onchange = alle.oninput = n.oninput = () => zeige();
  ende.onchange = () => { zeige(); if (ende.value === 'datum' && !bis) zeigeMonat(); };
  knopf.onclick = () => { if (monat.hidden) zeigeMonat(); else monat.hidden = true; };
  if (regel) { // vorhandene Wiederholung eintragen
    const r = regel, t = r.tage.slice().sort((a, b) => WT.indexOf(a) - WT.indexOf(b));
    if (t.length) an = t;
    wunsch = r.besonders || (r.monat && r.alle > 1) ? 'lassen' : r.art === 'woche' && r.alle === 1 && t.join() === WERKTAGE.join() ? 'werktage' : r.art === 'woche' && r.alle < 3 ? ['woche', 'zweiwochen'][r.alle - 1]
      : r.alle === 1 ? { wochentag: 'monatwt', letzter: 'monatende' }[r.monat] || r.art : 'eigene';
    if (wunsch === 'eigene') { einheit.value = r.art; alle.value = r.alle; }
    if (wunsch !== 'lassen' && r.bis) { bis = r.bis; ende.value = 'datum'; }
    if (wunsch !== 'lassen' && r.anzahl) { n.value = r.anzahl; ende.value = 'anzahl'; }
  }
  box.append(feld('Wiederholen', oft), eigene, tage, hinweis, endeZeile, datum, anzahl);

  const selbst = {
    box, zeige,
    geaendert: () => JSON.stringify(selbst.lesen()) !== vorher,
    /** Was fehlt noch? Leer = alles gut. */
    fehler: () => {
      if (!oft.value || oft.value === 'lassen') return '';
      if (oft.value === 'eigene' && !(Number.isInteger(+alle.value) && +alle.value >= 1 && +alle.value <= 99)) return 'Bei „Alle“ geht eine Zahl von 1 bis 99.';
      if (ende.value === 'datum' && !bis) return 'Bitte wähle den letzten Tag der Wiederholung.';
      if (ende.value === 'datum' && bis < start()) return 'Das Ende der Wiederholung liegt vor dem Termin.';
      if (ende.value === 'anzahl' && !(Number.isInteger(+n.value) && +n.value >= 2 && +n.value <= 999)) return 'Bei der Anzahl geht eine Zahl von 2 bis 999.';
      return '';
    },
    lesen: () => {
      const v = oft.value; if (v === 'lassen') return { wiederholen: v };
      const r = { wiederholen: v, wiederholenBis: v && ende.value === 'datum' ? bis : '', wiederholenAnzahl: v && ende.value === 'anzahl' ? +n.value : '' };
      const einfach = !r.wiederholenAnzahl && (['', 'tag', 'monat', 'jahr'].includes(v) || (['woche', 'zweiwochen'].includes(v) && gewaehlt().join() === WT[wochentagNr(start())]));
      if (einfach) return r; // so versteht es auch ein älteres Skript
      const w = { art: art(), alle: v === 'eigene' ? +alle.value : v === 'zweiwochen' ? 2 : 1 };
      if (w.art === 'woche') w.tage = v === 'werktage' ? WERKTAGE : gewaehlt();
      if (v === 'monatwt') w.monat = 'wochentag';
      if (v === 'monatende') w.monat = 'letzter';
      return Object.assign(r, { wiederholen: w });
    },
  };
  zeige(); fertig = true; vorher = JSON.stringify(selbst.lesen());
  return selbst;
}

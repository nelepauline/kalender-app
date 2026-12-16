// Geburtstage zum Abhaken. Die Häkchen liegen beim Skript und gelten auf allen Geräten.
let haken = new Set();
const setzeHaken = liste => { if (liste) haken = new Set(liste); };
const gratName = t => t.tag + '|' + t.name.trim().toLowerCase().slice(0, 40);
const gratuliert = t => haken.has(gratName(t));
const inEinerAnsicht = k => gewaehltIn(k, 'alle') || gewaehltIn(k, 'meine'); // erinnern, egal welche Ansicht gerade offen ist
const ERINNERN = 30; // so viele Tage bleibt ein vergessener Geburtstag stehen

async function gratuliere(t, an) {
  const z = zugang, n = gratName(t), setze = x => { if (x) haken.add(n); else haken.delete(n); zeichne(); };
  setze(an);
  try { const r = await frage('gratuliertSetzen', [n, an]); if (z === zugang) { setzeHaken(r); zeichne(); } }
  catch (f) { if (z === zugang) { setze(!an); melde('Nicht gespeichert: ' + f.message, true); } }
}
/** Runder Knopf zum Abhaken. */
function hakenKnopf(t) {
  const b = el('button', gratuliert(t) ? '✓' : '', 'abhaken'); b.type = 'button';
  b.setAttribute('aria-pressed', gratuliert(t)); b.setAttribute('aria-label', 'Gratuliert: ' + t.name); b.title = 'Gratuliert';
  b.onclick = e => { e.stopPropagation(); gratuliere(t, !gratuliert(t)); };
  return b;
}
/** Die letzten Wochen mitladen, damit kein offener Geburtstag fehlt. */
async function ladeGeburtstage() {
  if (!ein.gruppen.some(g => g.gratulieren)) return;
  for (const m of monateVon(plusTage(heute(), -ERINNERN), plusTage(heute(), 1))) await ladeMonat(m, inEinerAnsicht);
}
/** Leiste oben: alle Geburtstage bis heute, bei denen das Häkchen noch fehlt. */
function zeigeGratulieren() {
  const h = heute(), ab = plusTage(h, -ERINNERN), da = new Set(), offen = !ein.gruppen.some(g => g.gratulieren) ? [] : sammle(ab, plusTage(h, 1), inEinerAnsicht)
    .filter(t => t.grat && t.tag >= ab && t.tag >= t.g.gratulieren && t.tag <= h && !gratuliert(t) && !da.has(gratName(t)) && da.add(gratName(t))).reverse();
  $('gratulieren').hidden = !offen.length;
  $('gratulieren').replaceChildren(...offen.map(t => {
    const z = el('div', '', 'gzeile'), name = el('button', '', 'gname'), ja = el('button', 'Gratuliert', 'klein');
    name.type = ja.type = 'button';
    name.append(el('strong', t.tag === h ? 'Heute: ' : t.tag === plusTage(h, -1) ? 'Gestern: ' : schreibTag(t.tag, { day: 'numeric', month: 'long' }) + ': '), t.name);
    name.onclick = () => oeffneTermin(t); ja.onclick = () => gratuliere(t, true); ja.setAttribute('aria-label', 'Gratuliert: ' + t.name);
    z.append(name, ja); return z;
  }));
}

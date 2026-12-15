// Pastell-Palette: [Name, Farbe im hellen Modus, Farbe im dunklen Modus]. Gespeichert wird immer die helle.
const PALETTE = [
  ['Rosé', '#fec4d0', '#f2c3cc'],
  ['Lachs', '#ffc6be', '#f3c4bd'],
  ['Aprikose', '#fbcaaa', '#eec8af'],
  ['Vanille', '#edd2a2', '#e3cea9'],
  ['Butter', '#dcd9a4', '#d6d4aa'],
  ['Pistazie', '#cbdfac', '#c9d8b1'],
  ['Salbei', '#b2e4c2', '#b5dcc1'],
  ['Eisblau', '#a1e5dc', '#a9ddd6'],
  ['Wolke', '#a2e1f6', '#aadaea'],
  ['Vergissmeinnicht', '#bbd9ff', '#b9d3f5'],
  ['Veilchen', '#d5cffe', '#d0ccf3'],
  ['Zuckerwatte', '#eec7f0', '#e4c5e5'],
  ['Himbeere', '#f093a9', '#e98da3'],
  ['Koralle', '#f39689', '#ec8f83'],
  ['Pfirsich', '#eb9e69', '#e49863'],
  ['Honig', '#d7ab56', '#d1a550'],
  ['Zitrone', '#bdb75a', '#b7b054'],
  ['Limette', '#a2c06c', '#9cb966'],
  ['Minze', '#72c892', '#6cc28c'],
  ['Türkis', '#47cabc', '#3ec4b6'],
  ['Himmel', '#4cc3e5', '#44bdde'],
  ['Blau', '#80b6fb', '#7aaff4'],
  ['Lavendel', '#b2a6f7', '#aba0f0'],
  ['Flieder', '#d899db', '#d193d4'],
  ['Sand', '#dccfbc', '#d8ccb8'],
  ['Kakao', '#be9d87', '#bb9a84'],
  ['Moos', '#a0b291', '#9dae8e'],
  ['Nebel', '#c8ced5', '#c5cbd2'],
  ['Schiefer', '#95a7ba', '#92a4b7'],
  ['Mauve', '#bfa0b4', '#bc9db1'],
];
const DUNKEL = matchMedia('(prefers-color-scheme:dark)');
const pastell = f => PALETTE.find(p => p[1] === String(f).toLowerCase());
/** Farbe so, wie sie im aktuellen Modus aussehen soll. Eigene Farben und die von Google bleiben unverändert. */
const ton = f => { const p = pastell(f); return p ? 'var(--p' + p[1].slice(1) + ')' : f; };
function setzeToene() { PALETTE.forEach(p => document.documentElement.style.setProperty('--p' + p[1].slice(1), p[DUNKEL.matches ? 2 : 1])); }
DUNKEL.addEventListener('change', setzeToene); setzeToene();

/** Farbfeld: zeigt die Farbe, Antippen öffnet die Palette. tun(farbe) läuft erst bei „Fertig“. */
function farbFeld(farbe, name, tun) {
  const b = el('button', '', 'farbe'), setze = f => { farbe = f; b.style.setProperty('--f', ton(f)); };
  b.type = 'button'; b.setAttribute('aria-label', name + ' ändern'); setze(farbe);
  b.onclick = e => { e.preventDefault(); waehleFarbe(farbe, name, f => { setze(f); tun(f); }); };
  return b;
}

function waehleFarbe(farbe, name, tun) {
  const f = $('farbwahl'), kopf = el('div', '', 'fkopf'), zu = el('button', '✕', 'rund'), fertig = el('button', 'Fertig', 'haupt'), titel = el('h2', name), inhalt = el('div', '', 'finhalt');
  const probe = el('div', '', 'proben'), proben = ['Hell', 'Dunkel'].map((t, i) => { const a = el('div', '', 'probe ' + t.toLowerCase()), c = el('div', '', 'chip'); c.append(el('span', t, 'name'), el('div', '10:00')); a.append(c); probe.append(a); return [c, i + 1]; });
  const wie = el('p', '', 'leise'), gitter = el('div', '', 'palette'), l = el('label', '', 'eigenefarbe'), eigen = el('input');
  const zeige = () => {
    const p = pastell(farbe);
    proben.forEach(([c, i]) => { const x = p ? p[i] : farbe; c.style.setProperty('--f', x); c.style.setProperty('--k', x); c.classList.toggle('pastell', !!p); });
    wie.textContent = 'Ausgewählt: ' + (p ? p[0] : 'eigene Farbe');
    gitter.childNodes.forEach((b, i) => b.setAttribute('aria-pressed', PALETTE[i] === p));
  };
  PALETTE.forEach(p => { const b = el('button', '', 'farbe'); b.type = 'button'; b.title = p[0]; b.setAttribute('aria-label', p[0]); b.style.setProperty('--f', ton(p[1])); b.onclick = () => { farbe = p[1]; zeige(); }; gitter.append(b); });
  eigen.type = 'color'; eigen.value = farbe; eigen.oninput = () => { farbe = eigen.value; zeige(); };
  l.append(el('span', 'Andere Farbe'), eigen);
  titel.id = 'farbwahlTitel'; zu.type = fertig.type = 'button'; zu.setAttribute('aria-label', 'Schließen');
  zu.onclick = () => f.close();
  fertig.onclick = () => { f.close(); tun(farbe); };
  kopf.append(zu, titel, fertig); inhalt.append(probe, wie, gitter, l); f.replaceChildren(kopf, inhalt);
  zeige(); f.showModal();
}
$('farbwahl').onclick = e => { if (e.target === $('farbwahl')) $('farbwahl').close(); };

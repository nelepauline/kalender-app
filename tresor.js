// Speichert Link und Schlüssel nur verschlüsselt (AES-GCM, aus dem Passwort abgeleitet). Das Passwort selbst wird nirgends gespeichert.
const Tresor = (() => {
  const ORT = 'termine-app:tresor', RUNDEN = 600000;
  const text = b => btoa(String.fromCharCode(...new Uint8Array(b))), bytes = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  async function schluessel(passwort, salz, runden) {
    const roh = await crypto.subtle.importKey('raw', new TextEncoder().encode(passwort.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salz, iterations: runden }, roh, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  return {
    da: () => !!localStorage.getItem(ORT),
    loeschen: () => localStorage.removeItem(ORT),
    async speichern(daten, passwort) {
      const salz = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
      const zu = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await schluessel(passwort, salz, RUNDEN), new TextEncoder().encode(JSON.stringify(daten)));
      localStorage.setItem(ORT, JSON.stringify({ salz: text(salz), iv: text(iv), runden: RUNDEN, daten: text(zu) }));
    },
    async oeffnen(passwort) {
      const t = JSON.parse(localStorage.getItem(ORT));
      try {
        const auf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(t.iv) }, await schluessel(passwort, bytes(t.salz), t.runden), bytes(t.daten));
        return JSON.parse(new TextDecoder().decode(auf));
      } catch (f) { throw new Error('Das Passwort stimmt nicht.'); }
    },
  };
})();

// Speichert Link und Schlüssel verschlüsselt (AES-GCM) nur auf diesem Gerät.
// Der Schlüssel dafür gehört dem Browser und lässt sich nicht auslesen (extractable: false). Ein Passwort braucht die App nicht.
const Tresor = (() => {
  const ALT = 'termine-app:tresor'; // früher: mit Passwort verschlüsselt
  const bytes = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  /** tun(Ablage) läuft in einer Transaktion; fertig ist erst, wenn wirklich gespeichert wurde. */
  const ablage = (art, tun) => new Promise((gut, schlecht) => {
    const auf = indexedDB.open('termine-app', 1);
    auf.onupgradeneeded = () => auf.result.createObjectStore('tresor');
    auf.onerror = () => schlecht(auf.error);
    auf.onsuccess = () => {
      const db = auf.result, t = db.transaction('tresor', art), r = tun(t.objectStore('tresor'));
      t.oncomplete = () => { db.close(); gut(r.result); };
      t.onerror = t.onabort = () => { db.close(); schlecht(t.error); };
    };
  });
  return {
    /** Gibt die Verbindung zurück oder null, wenn dieses Gerät noch nicht verbunden ist. */
    async laden() {
      const t = await ablage('readonly', a => a.get('zugang'));
      if (!t) return null;
      return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: t.iv }, t.schluessel, t.daten)));
    },
    async speichern(zugang) {
      const schluessel = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']), iv = crypto.getRandomValues(new Uint8Array(12));
      const daten = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, schluessel, new TextEncoder().encode(JSON.stringify(zugang)));
      await ablage('readwrite', a => a.put({ schluessel, iv, daten }, 'zugang'));
      localStorage.removeItem(ALT);
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    },
    async loeschen() { localStorage.removeItem(ALT); await ablage('readwrite', a => a.delete('zugang')); },
    // Einmaliger Umzug von der alten Version mit Passwort
    altDa: () => !!localStorage.getItem(ALT),
    async altOeffnen(passwort) {
      const t = JSON.parse(localStorage.getItem(ALT));
      try {
        const roh = await crypto.subtle.importKey('raw', new TextEncoder().encode(passwort.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
        const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(t.salz), iterations: t.runden }, roh, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
        return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(t.iv) }, k, bytes(t.daten))));
      } catch (f) { throw new Error('Das Passwort stimmt nicht.'); }
    },
  };
})();

// Ersatz für Pakete, deren natives Modul im installierten Kalender-Build fehlt (siehe metro.config.js).
// Schon das Laden des echten Pakets wirft „Cannot find native module …“ und hält den Start an. Dieser Ersatz
// lädt ohne Fehler; erst wer eine Funktion daraus aufruft, bekommt einen Fehler.
function unavailable() {
  throw new Error('Das geht erst mit der nächsten Version des Kalenders.');
}

module.exports = new Proxy(
  {},
  {
    get(_target, key) {
      if (key === '__esModule') return true;
      if (typeof key === 'symbol' || key === 'then') return undefined;
      return new Proxy(unavailable, { get: () => unavailable });
    },
  },
);

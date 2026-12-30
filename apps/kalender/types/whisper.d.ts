// whisper.rn liefert für React Native seine Quellen (src/*.ts) und nutzt dort `global` wie in Node. Die App hat keine
// Node-Typen, darum hier nur dieser eine Name (Kalender, Sprechen, 2026-12-29).
// eslint-disable-next-line no-var
declare var global: typeof globalThis;

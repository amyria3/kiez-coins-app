/** Maße für Anheben und Ziehen (`liftDrag.ts`), ohne React Native, damit Tests und Stile sie beim Laden haben */
export const DRAG_AT = 64;
/** Nach oben folgt die Karte nur zu diesem Teil dem Finger */
export const UP_FACTOR = 0.4;
/** Platz über der Reihe, in den die Karte beim Anheben und Hochziehen ragen darf, ohne abgeschnitten zu werden */
export const UP_ROOM = 52;
export const LIFT_MS = 250;
/** Ohne Halten: ab so viel waagerechter Bewegung gehört der Zug dem Wischen */
export const SWIPE_SLOP = 10;

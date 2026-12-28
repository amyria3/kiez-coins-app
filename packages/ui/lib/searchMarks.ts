/**
 * Vergleichen und Markieren für Suchen (aus der Suche in „Dein Konto“, Maria Arkadieff, 28.12.2026). Groß- und
 * Kleinschreibung und Akzente zählen nicht („uber“ findet „Über“), ß zählt wie ss.
 */

/** Vergleichbare Form eines Texts und zu jedem Zeichen die Stelle im Original */
export function fold(s: string): { text: string; at: number[] } {
  let text = '';
  const at: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i].toLowerCase();
    const folded = c === 'ß' ? 'ss' : c.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    for (const f of folded) {
      text += f;
      at.push(i);
    }
  }
  return { text, at };
}

/**
 * Teilt einen Text in Stücke und markiert die, in denen ein Wort der Suche steht (Maria Arkadieff, 28.12.2026: „Geht
 * es Worte fett zu machen?“). Markiert wird das gefundene Stück selbst, nicht das ganze Wort darum herum, wie in der
 * Suche des Browsers; so sieht man, was genau gepasst hat.
 */
export function markHits(text: string, words: string[]): { text: string; hit: boolean }[] {
  if (!words.length || !text) return [{ text, hit: false }];
  const f = fold(text);
  const hit = new Array<boolean>(text.length).fill(false);
  for (const w of words) {
    for (let i = f.text.indexOf(w); i >= 0; i = f.text.indexOf(w, i + w.length)) {
      for (let j = f.at[i]; j <= f.at[i + w.length - 1]; j++) hit[j] = true;
    }
  }
  const parts: { text: string; hit: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = parts[parts.length - 1];
    if (last && last.hit === hit[i]) last.text += text[i];
    else parts.push({ text: text[i], hit: hit[i] });
  }
  return parts;
}

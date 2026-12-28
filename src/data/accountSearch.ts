/**
 * Suche in „Dein Konto“ (Maria Arkadieff, 28.12.2026: „Volltext-Suche“): reine Logik ohne React Native, geprüft in
 * tests/accountSearch.test.ts. Gesucht wird in dem, was eine Zeile selbst zeigt (Titel, Unterzeile), und im Text der
 * Seite, die sie öffnet. Die Texte der Seiten erzeugt scripts/konto-suche.mjs aus dem Code (src/data/kontoSuche.json).
 *
 * Jedes Wort der Suche muss vorkommen, egal in welchem Text der Zeile. Groß- und Kleinschreibung und Akzente zählen
 * nicht („uber“ findet „Über“), ß zählt wie ss.
 */

/** Ab so vielen Zeichen sucht die Seite, wie die Schaufenster-Suche im Feed (SEARCH_MIN) */
export const ACCOUNT_SEARCH_MIN = 2;

/** So lang ist ein Ausschnitt aus dem Text einer Seite höchstens, etwa eine Zeile am Handy */
const SNIPPET = 64;
/** So viele Zeichen stehen höchstens vor dem gefundenen Wort */
const LEAD = 20;

/** Vergleichbare Form eines Texts und zu jedem Zeichen die Stelle im Original */
function fold(s: string): { text: string; at: number[] } {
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

/** Wörter der Suche in vergleichbarer Form; leer, solange die Suche zu kurz ist */
export function searchWords(query: string): string[] {
  const q = query.trim();
  if (q.length < ACCOUNT_SEARCH_MIN) return [];
  return fold(q).text.split(/\s+/).filter(Boolean);
}

/**
 * Ausschnitt um das gefundene Wort: Kurze Texte stehen ganz da, lange ab einer Wortgrenze vor dem Wort, mit „…“ an
 * den gekürzten Enden.
 */
export function snippet(text: string, start: number): string {
  const s = text;
  if (s.length <= SNIPPET) return s;
  let from = Math.max(0, start - LEAD);
  // Erste Wortgrenze nach `start - LEAD`, damit vor dem gefundenen Wort noch etwas Zusammenhang steht
  if (from > 0) {
    const space = s.indexOf(' ', from - 1);
    from = space >= 0 && space < start ? space + 1 : start;
  }
  let to = Math.min(s.length, from + SNIPPET);
  if (to < s.length) {
    const space = s.lastIndexOf(' ', to);
    if (space > start) to = space;
  }
  return `${from > 0 ? '… ' : ''}${s.slice(from, to).replace(/[\s,;:]+$/, '')}${to < s.length ? ' …' : ''}`;
}

/**
 * Passt eine Zeile zur Suche?
 * - `false`: nein
 * - `true`: ja, und zwar in dem, was die Zeile selbst zeigt; sie bleibt, wie sie ist
 * - Text: ja, im Text ihrer Seite; der Ausschnitt steht als Unterzeile da, damit man sieht, was dort passt
 */
export function matchRow(words: string[], own: string[], page: readonly string[]): boolean | string {
  if (!words.length) return true;
  const ownText = fold(own.join(' ')).text;
  const missing = words.filter((w) => !ownText.includes(w));
  if (!missing.length) return true;
  const texts = page.map((p) => p.replace(/\s+/g, ' ').trim());
  const folded = texts.map(fold);
  // Alle Wörter, die die Zeile nicht selbst zeigt, müssen in den Texten der Seite stehen
  if (!missing.every((w) => folded.some((f) => f.text.includes(w)))) return false;
  // Ausschnitt aus dem Text, der die meisten Wörter enthält; bei Gleichstand der, der mit dem Wort beginnt (eine
  // Überschrift wie „Kalender nutzen“ sagt mehr als „Apple Kalender“), danach der kürzere
  const score = (i: number) => {
    const f = folded[i];
    return [missing.filter((w) => f.text.includes(w)).length, missing.some((w) => f.text.startsWith(w)) ? 1 : 0, -texts[i].length];
  };
  let best = -1;
  let bestScore = [0, 0, 0];
  folded.forEach((_f, i) => {
    const sc = score(i);
    const k = sc.findIndex((v, j) => v !== bestScore[j]);
    if (sc[0] > 0 && (best < 0 || (k >= 0 && sc[k] > bestScore[k]))) {
      best = i;
      bestScore = sc;
    }
  });
  const hit = folded[best];
  const word = missing.find((w) => hit.text.includes(w)) as string;
  return snippet(texts[best], hit.at[hit.text.indexOf(word)]);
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

/**
 * Bricht eine Zeile mitten im Wort um? Das iPhone trennt in React Native nicht nach Silben: Passt ein Wort nicht in die
 * Breite, bricht es an einem beliebigen Buchstaben, ohne Trennstrich („Jogg/en“, „Zahn/arzt“; Simulator am Mac,
 * 2026-12-30, 7 Tage). Das widerspricht den Regeln zum Umbruch (UX_UI_Regeln, „So brechen Texte um“): im Browser
 * trennt die Silbentrennung mit Strich, sonst wird gekürzt, nicht umbrochen.
 *
 * `lines` sind die gesetzten Zeilen aus `onTextLayout`. Endet eine Zeile auf Buchstabe oder Ziffer und beginnt die
 * nächste ebenso, ging der Schnitt durch ein Wort. Endet sie auf Leerzeichen, Trennstrich oder Zeilenumbruch, nicht.
 */
export function breaksWord(lines: string[]): boolean {
  for (let i = 0; i < lines.length - 1; i++) {
    if (/[\p{L}\p{N}]$/u.test(lines[i]) && /^[\p{L}\p{N}]/u.test(lines[i + 1])) return true;
  }
  return false;
}

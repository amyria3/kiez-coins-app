// Mehrzahlformen und Platzhalter in Texten, ohne App-Abhängigkeiten (getestet in tests/plural.test.ts).
import type { Lang } from './texts';

/** Mehrzahlregeln für ganze Zahlen (CLDR, vereinfacht) */
export function pluralCategory(l: Lang, n: number): string {
  const abs = Math.abs(Math.trunc(n));
  const m10 = abs % 10;
  const m100 = abs % 100;
  switch (l) {
    case 'fr':
      return abs === 0 || abs === 1 ? 'one' : 'other';
    case 'uk':
    case 'ru':
      if (m10 === 1 && m100 !== 11) return 'one';
      if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'few';
      return 'many';
    case 'ar':
      if (abs === 0) return 'zero';
      if (abs === 1) return 'one';
      if (abs === 2) return 'two';
      if (m100 >= 3 && m100 <= 10) return 'few';
      if (m100 >= 11) return 'many';
      return 'other';
    case 'he':
      if (abs === 1) return 'one';
      if (abs === 2) return 'two';
      return 'other';
    default:
      return abs === 1 ? 'one' : 'other';
  }
}

/** „{n, plural, one {# Tag} other {# Tage}}“ auflösen, dann Platzhalter einsetzen. Fälle dürfen einfache Platzhalter wie {zeit} enthalten. */
export function formatTemplate(template: string, vars: Record<string, string | number | null | undefined> | undefined, l: Lang): string {
  let out = template;
  if (vars && out.includes(', plural,')) {
    out = out.replace(/\{(\w+), plural,((?:\s*[=\w]+\s*\{(?:[^{}]|\{\w+\})*\})+)\s*\}/g, (all, name: string, cases: string) => {
      const value = Number(vars[name]);
      if (Number.isNaN(value)) return all;
      const options = new Map<string, string>();
      cases.replace(/([=\w]+)\s*\{((?:[^{}]|\{\w+\})*)\}/g, (_: string, k: string, v: string) => {
        options.set(k, v);
        return '';
      });
      const chosen = options.get(`=${value}`) ?? options.get(pluralCategory(l, value)) ?? options.get('other') ?? '';
      return chosen.replace(/#/g, String(value));
    });
  }
  if (vars) {
    for (const [name, value] of Object.entries(vars)) out = out.split(`{${name}}`).join(String(value ?? ""));
  }
  return out;
}

import { createContext, forwardRef, Children, useCallback, useContext, type ReactNode } from 'react';
import { Alert, Platform, StyleSheet, Text as RNText, type TextProps } from 'react-native';

import { getLanguage, tPadded, t, useTexts } from '@kiezcoins/sprache/texts';
import { protectSpaces, withFrenchSpaces, withGenderColon, withWordJoints } from '../lib/wordJoints';
import { useSpaceText } from '@kiezcoins/ui/theme/signal';
import { color } from '@kiezcoins/ui/theme/tokens';

/**
 * `Text` mit Übersetzung: Reine Textstücke in den Kindern laufen durch `t()` (data/texts.ts).
 * Alle Screens und Komponenten importieren `Text` von hier statt aus react-native.
 * Texte mit Werten darin (Namen, Zahlen) übersetzt `t('… {name} …', { name })` an der Stelle selbst.
 */
type Props = TextProps & {
  /**
   * Namen, Decknamen, Gruppennamen: weder `t()` noch die Übersetzung im Browser fassen sie an.
   * Safari machte sonst aus „Sof“ ein „Sofa“ (Daria, 21.10.2026). Im Web setzt das `translate="no"`.
   */
  noTranslate?: boolean;
  /**
   * Schon übersetzt, etwa Seitentitel aus `t(title)`: kein zweites `t()`, aber getrennt wird nur an Wortfugen mit Strich
   * (`lib/wordJoints.ts`), nie nach Silben. Der Titel kann auch ein Name sein (Gruppe, Schaufenster), und Namen werden
   * nie nach Silben getrennt. Passt ein Wort nicht, wird der Titel kleiner (`WordFit`).
   */
  translated?: boolean;
};

/**
 * Karla läuft enger (Daria, 2026-11-11): −0,4 als Standard, wenn der Stil keinen eigenen Abstand setzt. Auch für
 * `Animated.Text`, das nicht über `Text` läuft (2026-12-02: Im Umschalter war die gemessene Breite sonst schmaler als
 * die gezeichnete, und in Mono wurde der gewählte Reiter gekürzt).
 */
const KARLA_SPACING = -0.4;
/**
 * Ersatzschrift im Web (2026-12-30): Die App meldet jede Schrift nur per @font-face an und der Browser lädt sie erst,
 * wenn sie gebraucht wird (theme/fonts.ts). Bis dahin, und wenn eine Datei nicht ankommt, nahm er seine
 * Standardschrift, eine Serifenschrift. Auf der Digitalen Visitenkarte standen „Webseiten“ und „Soziale Netzwerke“ so
 * in Times. Jetzt steht dahinter die Systemschrift (`System`, von react-native-web ersetzt), bei Space Mono `monospace`.
 */
const webFallback = (family: string) => `${family}, ${family.startsWith('SpaceMono') ? 'monospace' : 'System'}`;
export function withKarlaSpacing<S>(style: S): S {
  const flat = StyleSheet.flatten(style as TextProps['style']);
  const family = flat?.fontFamily;
  if (!family) return style;
  const karla = family.startsWith('Karla') && flat.letterSpacing == null;
  const web = Platform.OS === 'web' && !family.includes(',');
  if (!karla && !web) return style;
  return [style, { ...(karla ? { letterSpacing: KARLA_SPACING } : null), ...(web ? { fontFamily: webFallback(family) } : null) }] as S;
}

/**
 * Zeilenumbruch an einer Stelle für die ganze App (Daria, 2026-11-24: „Solche Umbrüche sind seltsam … nicht erlauben
 * und zentral steuern“). Vorher brach der Browser zu lange Wörter an beliebiger Stelle ohne Trennstrich
 * („Öffnungsze|iten“, „Teeprob|e“), weil react-native-web `word-wrap: break-word` setzt.
 * - Web: Silbentrennung nach den Regeln der Sprache (`hyphens: auto`, Sprache aus `<html lang>`, gesetzt in
 *   data/texts.ts), nur bei Wörtern ab 10 Zeichen und mit mindestens 5 Zeichen vor und nach dem Strich (Audit A4,
 *   2026-11-29: Mit 8 und 4 trennte der Browser „Me-Chal-lenge“ in der rechten Spalte; kurze Wörter der Oberfläche
 *   bleiben jetzt ganz, lange Lesewörter trennen weiter). Erst wenn ein Wort auch so nicht passt, bricht es hart um
 *   (`overflow-wrap: break-word`). `text-wrap: pretty` vermeidet einzelne
 *   Wörter allein in der letzten Zeile. Browser ohne diese Angaben ignorieren sie.
 * - Lange Wörter der App trennen im Web an der Wortfuge („Benach-richtigungen“, `lib/wordJoints.ts`).
 * - Android: Silbentrennung des Systems (`android_hyphenationFrequency`).
 * - Namen, Adressen, Mail und Links (`noTranslate`) werden nie getrennt, nur im Notfall umgebrochen.
 * Die Layouts geben Text trotzdem genug Breite (UX-Regeln, „So brechen Texte um“).
 */
const WRAP_WEB = { hyphens: 'auto', hyphenateLimitChars: '10 5 5', WebkitHyphenateLimitBefore: 5, WebkitHyphenateLimitAfter: 5, overflowWrap: 'break-word', textWrap: 'pretty' } as object;
const WRAP_WEB_NAMES = { hyphens: 'manual', overflowWrap: 'break-word', textWrap: 'pretty' } as object;
/**
 * Eine Zeile: ohne `textWrap`. Im Browser setzt `text-wrap: pretty` auch den Umbruch wieder an und hebt das `nowrap`
 * von `numberOfLines={1}` auf, dann stand der Text doch auf mehreren Zeilen (2026-11-28, kurze Liste im Kalender).
 */
const ONE_LINE_WEB = { hyphens: 'manual', overflowWrap: 'break-word' } as object;
const wrapStyle = (noTranslate?: boolean, oneLine?: boolean, translated?: boolean) =>
  Platform.OS === 'web' ? (oneLine ? ONE_LINE_WEB : noTranslate || translated ? WRAP_WEB_NAMES : WRAP_WEB) : null;
/**
 * Text in einem Text (Name, Marke, Link im Fließtext) erbt den Umbruch vom äußeren Text und setzt nur das Trennen
 * aus. Mit eigenem `text-wrap` hob er das `nowrap` einer einzeiligen Vorschau auf, und der Rest lief unter der
 * gekürzten Zeile weiter (2026-11-29, verlinkte @Namen im Feed am Desktop).
 */
const NESTED_NAME_WEB = { hyphens: 'manual' } as object;
const InText = createContext(false);

/**
 * Höchstens so stark wächst Schrift mit der Systemschrift, überall (Entscheidung 2026-12-30 nach vier Runden im
 * Simulator: an einer Stelle statt Stelle für Stelle). Gilt für jeden `Text` ohne eigene Angabe und für die
 * Eingabefelder der geteilten Bauteile. Bei normaler Schrift ändert sich nichts. Was auch so noch mitten im Wort bricht,
 * regelt `useWordScale` (WordFit.tsx). Vorher 2 nur an festen Plätzen: Umschalter, Titel im Kopf, Spalten im Raster,
 * Seitentitel, Knöpfe, Chips, der Weg zurück. Darüber brachen am iPhone bei größter Schrift Wörter mitten durch („Heu/te“) und Reiter wurden
 * wieder gekürzt (Simulator am Mac, 2026-12-30). Fließtext wächst weiter ohne Grenze. Auch UIKit lässt Bedienelemente
 * wie den Segmented Control nicht unbegrenzt mitwachsen.
 */
export const MAX_FONT_SCALE = 1.6;

/**
 * Überschriften (Seitentitel, Titel im Kopf, Abschnitte) wachsen weniger als Fließtext, damit die Rangfolge bleibt:
 * Sonst stand ein langer Name in der Liste größer als die Überschrift darüber (Simulator, 2026-12-30).
 */
export const HEADING_SCALE = 1.3;

/**
 * Schrift im Ton des Themes (Daria, 2026-11-24: „eine weniger rosa Farbe, … konsistent mit gelben Buttons“): Haupt- und
 * Nebenschrift (`color.text.primary`, `color.text.secondary`) nehmen im Schaufenster, in Me & Myself und in Functional
 * den Farbton des Akzents an (`color.textTone`). Alle anderen Farben bleiben, wie der Stil sie setzt.
 */
function toneColor(style: TextProps['style'], tone: { primary: string; secondary: string }): TextProps['style'] {
  if (tone.primary === color.text.primary) return style;
  const c = StyleSheet.flatten(style)?.color;
  if (c === color.text.primary) return [style, { color: tone.primary }];
  if (c === color.text.secondary) return [style, { color: tone.secondary }];
  return style;
}

export const Text = forwardRef<RNText, Props>(function Text({ children, accessibilityLabel, noTranslate, translated, style, ...props }, ref) {
  useTexts();
  const tone = useSpaceText();
  const nested = useContext(InText);
  const setRef = useCallback(
    (node: RNText | null) => {
      if ((noTranslate || translated) && Platform.OS === 'web' && node) {
        const el = node as unknown as HTMLElement;
        el.setAttribute?.('translate', 'no');
        el.classList?.add('notranslate');
      }
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    },
    [ref, noTranslate, translated],
  );
  return (
    <RNText
      ref={setRef}
      accessibilityLabel={accessibilityLabel ? t(accessibilityLabel) : accessibilityLabel}
      android_hyphenationFrequency={noTranslate || translated ? 'none' : 'normal'}
      style={[
        nested ? (Platform.OS === 'web' && noTranslate ? NESTED_NAME_WEB : null) : wrapStyle(noTranslate, props.numberOfLines === 1, translated),
        toneColor(withKarlaSpacing(style), tone),
      ]}
      {...props}
      // Eigene Angabe gilt (0 hebt die Grenze auf); Text in einem Text erbt sie vom äußeren
      maxFontSizeMultiplier={props.maxFontSizeMultiplier ?? (nested ? undefined : MAX_FONT_SCALE)}
    >
      <InText.Provider value>{mapStrings(noTranslate || translated ? children : translateChildren(children), noTranslate ? protectSpaces : withJoints)}</InText.Provider>
    </RNText>
  );
});

/** Trennen an der Wortfuge, nur im Web, wo der Browser trennt (lib/wordJoints.ts) */
const withJoints = (value: string) => {
  const lang = getLanguage();
  return protectSpaces(withFrenchSpaces(Platform.OS === 'web' ? withGenderColon(withWordJoints(value, lang)) : value, lang));
};

function mapStrings(children: ReactNode, fn: (s: string) => string): ReactNode {
  if (typeof children === 'string') return fn(children);
  if (Array.isArray(children)) return Children.map(children, (child) => (typeof child === 'string' ? fn(child) : child));
  return children;
}

function translateChildren(children: ReactNode): ReactNode {
  if (typeof children === 'string') return tPadded(children);
  if (Array.isArray(children)) {
    return Children.map(children, (child) => (typeof child === 'string' ? tPadded(child) : child));
  }
  return children;
}

let alertPatched = false;
/** Titel, Meldung und Buttons von `Alert.alert` übersetzen. Einmal im Root-Layout aufrufen (nach WebAlert). */
export function translateAlerts() {
  if (alertPatched) return;
  alertPatched = true;
  const original = Alert.alert;
  Alert.alert = (title, message, buttons, options) =>
    original(
      t(title),
      message ? t(message) : message,
      buttons?.map((b) => (b.text ? { ...b, text: t(b.text) } : b)),
      options,
    );
}

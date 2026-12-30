import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { isTouchWeb } from '../lib/touchWeb';
import { useKeyboardHeight } from '@kiezcoins/ui/components/Keyboard';
import { Animated, I18nManager, Platform, Pressable, StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { MAX_FONT_SCALE, Text } from '@kiezcoins/ui/components/T';
import * as Clipboard from 'expo-clipboard';

import { themed, color, radius, size, space, stroke, text, withAlpha, shapes, fields, palette } from '@kiezcoins/ui/theme/tokens';
import { useAccentColor, useFocusColor, useSpaceText, useToggleOffColor } from '@kiezcoins/ui/theme/signal';
import { Glass, glassControls } from '@kiezcoins/ui/components/Glass';
import { fitShape, SWITCH_KNOB, SWITCH_TRACK } from '@kiezcoins/ui/components/handSwitch';
import { nudgeStyles, useNextField, type Nudge } from '@kiezcoins/ui/components/Nudge';
import { Icon, type IconName } from '@kiezcoins/ui/components/icons/Icon';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { useWordScale } from '@kiezcoins/ui/components/WordFit';
import { isRtl, t } from '@kiezcoins/sprache/texts';
import { SaveMark, type SaveState } from '@kiezcoins/ui/components/SaveMark';
import { textHeight } from '@kiezcoins/ui/lib/textHeight';

type TextFieldProps = Omit<TextInputProps, 'style'> & {
  label: string;
  helperText?: string;
  /**
   * Hinweis als eigenes Element statt `helperText`, z. B. ein Hinweis, der zugleich eine Wahl ist (PrivacyOption,
   * 2026-12-01). Fehler und Nudge-Hinweis ersetzen ihn wie den Hilfetext.
   */
  helper?: ReactNode;
  /** Zustand „Error“: Rahmen und Hilfetext in color/accent/error. Der Fehlertext ersetzt den Hilfetext. */
  error?: string;
  /** Ziel für einen deaktivierten Button: hervorgehoben mit Hinweis, sobald etwas fehlt (Nudge.tsx) */
  nudge?: Nudge;
  /** Pflichtfeld: Stern in der Signalfarbe hinter der Bezeichnung */
  required?: boolean;
  /** Zugriff auf das Eingabefeld, etwa um es nach einem Wechsel zu fokussieren */
  inputRef?: RefObject<TextInput | null>;
  /**
   * Ohne Fokus das Ende des Werts zeigen statt den Anfang (Daria, 2026-11-14). Standard bei Adressen
   * (`keyboardType="url"`): Bei langen Links unterscheidet sich meist nur das Ende.
   */
  showEnd?: boolean;
  /** Füllt die Höhe, die der Platz drumherum vorgibt (mehrzeilig, z. B. Beschreibung neben anderen Feldern) */
  fill?: boolean;
  /** Ohne Fokus kürzt das Feld zu langen Text mit „…“ ab, statt ihn abzuschneiden (Daria, 2026-11-30) */
  truncate?: boolean;
  /**
   * Ebene im Feld über der Eingabe, z. B. Vorschläge, die im leeren Feld schweben (Daria, 20.12.2026). Sie füllt das
   * Feld samt Rand; nur ihre eigenen Knöpfe fangen das Tippen, daneben trifft man die Eingabe.
   */
  inside?: ReactNode;
  /**
   * Passwort- und Token-Felder: „Anzeigen“ rechts im Feld macht den Inhalt zum Prüfen sichtbar, „Verbergen“ wieder zu
   * Punkten (Maria, 20.12.2026: „Bitte auch Sichtbarkeit einschalten können“, Zugangs-Token beim Weiterposten).
   */
  revealable?: boolean;
  /** Live speichern: „Gespeichert ✓“ rechts neben der Beschriftung (`useSaveMarks`, Maria Arkadieff, 2026-12-21) */
  saveState?: SaveState;
  /**
   * Zeichen rechts im Feld, z. B. der Griff zum Verschieben eines Links (Maria, 21.12.2026: „das Zeichen für das Bewegen
   * innerhalb des Inputs“). Die Eingabe hält davor Abstand, damit kein Text darunter läuft.
   */
  end?: ReactNode;
};

/**
 * Felder, die Handy und Browser als E-Mail bzw. Name erkennen: passende Tastatur und Vorschläge zum Ausfüllen,
 * z. B. die eigene Adresse, wenn man sich etwas selbst schickt (2026-11-23). Telefon ebenso (UX-Regeln, „So klappen Optionen auf“). Als Props an `TextField` geben.
 */
export const EMAIL_FIELD = {
  keyboardType: 'email-address',
  inputMode: 'email',
  autoComplete: 'email',
  textContentType: 'emailAddress',
  autoCapitalize: 'none',
  autoCorrect: false,
} as const;
export const NAME_FIELD = { autoComplete: 'name', textContentType: 'name' } as const;
export const GIVEN_NAME_FIELD = { autoComplete: 'given-name', textContentType: 'givenName' } as const;
export const PHONE_FIELD = { keyboardType: 'phone-pad', inputMode: 'tel', autoComplete: 'tel', textContentType: 'telephoneNumber' } as const;

/** Figma „TextField“ (Default, Focused, Error) */
/**
 * Pille neben einem Eingabefeld, z. B. „Löschen ✕“ neben einem Link (Maria, 21.12.2026): Abstand von oben, damit die
 * Pille (44 hoch) mittig auf Höhe des Eingabefelds unter seiner Bezeichnung steht.
 */
export const SIDE_PILL_TOP = 17;

/**
 * Wie weit ein Ghost-Knopf mit Plus am Ende, z. B. „Weiteren Link hinzufügen +“, rechts über die Spalte ragt, damit die
 * Mitte des Plus (22 breit) unter der Mitte des Kreuzes der Pillen daneben steht (Kreuz 12, Polsterung der Pille 16).
 * `pad`: Polsterung des Knopfs rechts (24, am Desktop 12). Maria, 21.12.2026: „rechtsbündig … unter den anderen Icons“.
 */
export const ghostUnderPill = (pad: number) => pad + 22 / 2 - (space[16] + 12 / 2);

export function TextField({
  label,
  helperText,
  helper: helperNode,
  error,
  multiline,
  onFocus,
  onBlur,
  nudge,
  onChangeText,
  onSubmitEditing,
  required,
  showEnd: showEndProp,
  fill,
  truncate,
  inputRef: outerInputRef,
  inside: insideProp,
  revealable,
  saveState,
  end,
  ...inputProps
}: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const canReveal = !!revealable && !!inputProps.secureTextEntry && !multiline;
  const keyboardHeight = useKeyboardHeight();
  const [contentHeight, setContentHeight] = useState(0);
  const ownInputRef = useRef<TextInput>(null);
  const inputRef = outerInputRef ?? ownInputRef;
  const ownViewRef = useRef<View>(null);
  const viewRef = nudge?.ref ?? ownViewRef;
  // Enter springt ins nächste Feld, nach dem letzten zum Absende-Button, sofern das Feld selbst nichts abschickt.
  // Mehrzeilige Felder (Beschreibung) behalten Enter für den Zeilenumbruch.
  const goNext = useNextField(inputRef, viewRef);
  const advances = !multiline && !onSubmitEditing && !!goNext;
  const hinted = !error && !!nudge?.hint;
  const inside = insideProp;
  // Breite des Rands: Was am Ende steht, bleibt beim kräftigeren Rand des aktiven Felds an seinem Platz. Der Browser
  // zeichnet einen Rand von 1,5 als 1, dann rechnet der Abstand mit 1 (gemessen 2026-12-30, sonst 0,5 daneben)
  const edge = Platform.OS === 'web' ? Math.floor(focused || hinted ? stroke.focus : fields.line) : focused || hinted ? stroke.focus : fields.line;
  // „Anzeigen“ oder ein Zeichen am Ende stehen in der Zeile des Felds neben der Eingabe, nicht darüber (Maria Arkadieff,
  // 2026-12-30: „jedes Item … flex oder grid“). Den Rahmen trägt dann die Zeile, die Eingabe ist innen ohne Rand.
  const adornment = canReveal ? (
    <Pressable
      style={({ pressed }) => [styles.reveal, { paddingRight: space[12] - edge }, pressed && styles.switchLabelPressed]}
      onPress={() => setRevealed((r) => !r)}
      accessibilityRole="button"
      accessibilityLabel={t(revealed ? '{label} verbergen' : '{label} anzeigen', { label: t(label) })}
    >
      <Text style={styles.revealText}>{revealed ? 'Verbergen' : 'Anzeigen'}</Text>
    </Pressable>
  ) : end ? (
    <View style={[styles.end, { paddingRight: space[12] - edge }]}>{end}</View>
  ) : null;
  const accent = useFocusColor();
  // Schrift, Rand und Platzhalter im Ton des Themes (Daria, 2026-11-24), in Friendship Puder
  const tone = useSpaceText();
  // Bei Nacht steht das Feld als Fläche, die Linie zeigt nur Fokus und Fehler (`shapes`, 2026-11-30)
  const borderColor = error || hinted ? color.accent.error : focused ? accent : !shapes.outlined ? 'transparent' : fields.inkLine ? color.text.primary : tone.secondary;
  const helper = error ?? nudge?.hint ?? helperText;
  const showEnd = !multiline && (showEndProp ?? inputProps.keyboardType === 'url');
  const value = inputProps.value ?? '';
  // Web: ans Ende scrollen, solange das Feld keinen Fokus hat. Native: Cursor ohne Fokus ans Ende (s. selection unten).
  useEffect(() => {
    if (!showEnd || focused || Platform.OS !== 'web') return;
    const node = inputRef.current as unknown as HTMLInputElement | null;
    if (node && typeof node.scrollLeft === 'number') node.scrollLeft = node.scrollWidth;
  }, [showEnd, focused, value, inputRef]);
  // Mehrzeilig im Browser: Höhe in einem Schritt messen. Feld kurz auf 0 setzen, dann ist scrollHeight die Höhe des
  // Texts samt Innenabstand, dazu der Rand (textHeight). Die gemeldete contentSize zählt nicht: Sie ist nie kleiner als
  // das Feld selbst, misst also die eigene Höhe mit. Nach dem Ausschneiden eines langen Texts schrumpfte das Feld deshalb
  // in 4-px-Schritten, ein Rendern pro Schritt, bis React abbrach (Fehler #185, Daria 01.12.2026). Und solange die
  // Eingabe gerade keinen Verweis aufs Feld hat (beim Neuverbinden der Refs nach einem Rendern), lief das Formular über
  // genau diesen Wert in die Schleife und stürzte ab, oder das Feld wuchs über die ganze Seite (Maria Arkadieff,
  // 2026-12-30). Fehlt der Verweis, wird ein Bild später gemessen. Gemessen wird auch bei jeder Änderung, weil
  // contentSize beim Schrumpfen nicht mehr gemeldet wird.
  const retryFit = useRef(0);
  useEffect(() => () => cancelAnimationFrame(retryFit.current), []);
  const fitHeight = () => {
    const node = inputRef.current as unknown as HTMLTextAreaElement | null;
    if (!node?.style || typeof node.scrollHeight !== 'number') {
      if (!retryFit.current && typeof requestAnimationFrame === 'function') {
        retryFit.current = requestAnimationFrame(() => {
          retryFit.current = 0;
          fitHeight();
        });
      }
      return;
    }
    const h = textHeight(node);
    // Hysterese: Rundungsabweichungen der Pixeldichte (±1–2 px) lösen kein neues Rendern aus
    setContentHeight((prev) => (Math.abs(h - prev) > 2 ? h : prev));
  };
  const input = (
    <TextInput
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      ref={inputRef}
      returnKeyType={advances ? 'next' : undefined}
      submitBehavior={advances ? 'submit' : undefined}
      {...inputProps}
      secureTextEntry={inputProps.secureTextEntry && !(canReveal && revealed)}
      // Automatischer Fokus ist gewollt (UX_UI_Regeln, Daria 2026-11-15). Ein sichtbares Feld ist immer bedienbar:
      // Hat es den Fokus, aber keine Tastatur (iOS öffnet sie nur bei einem Fokus aus einem Tippen), löst das
      // Antippen den Fokus kurz. Das Tippen setzt ihn dann neu, und die Tastatur geht auf.
      onTouchStart={(e) => {
        if (isTouchWeb && keyboardHeight === 0) {
          const node = inputRef.current as unknown as HTMLElement | null;
          if (node && typeof document !== 'undefined' && document.activeElement === node) node.blur();
        }
        inputProps.onTouchStart?.(e);
      }}
      selection={showEnd && !focused && Platform.OS !== 'web' ? { start: value.length, end: value.length } : inputProps.selection}
      placeholder={inputProps.placeholder ? t(inputProps.placeholder) : inputProps.placeholder}
      onSubmitEditing={(e) => {
        if (onSubmitEditing) onSubmitEditing(e);
        else if (advances) goNext?.();
      }}
      accessibilityLabel={required ? t('{label}, Pflichtfeld', { label: t(label) }) : t(label)}
      accessibilityHint={helper ? t(helper) : helper}
      multiline={multiline}
      scrollEnabled={multiline ? false : undefined}
      onContentSizeChange={multiline && Platform.OS === 'web' ? () => fitHeight() : undefined}
      // Breite ändert sich ohne neues Rendern (Spalten wachsen animiert, wer schreibt, bekommt mehr Platz): Dann bricht
      // der Text anders um, und die Höhe muss neu gemessen werden, sonst schneidet das Feld ihn ab
      onLayout={(e) => {
        if (multiline && Platform.OS === 'web') fitHeight();
        inputProps.onLayout?.(e);
      }}
      placeholderTextColor={tone.secondary === color.text.secondary ? color.text.placeholder : withAlpha(tone.secondary, 0.45)}
      selectionColor={accent}
      onChangeText={(v) => {
        nudge?.clear();
        if (multiline && Platform.OS === 'web') fitHeight();
        onChangeText?.(v);
      }}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      style={[
        styles.input,
        multiline && styles.inputMultiline,
        multiline && Platform.OS === 'web' && contentHeight
          ? fill
            ? { minHeight: Math.max(88, contentHeight) }
            : { height: Math.max(88, contentHeight) }
          : null,
        fill && !adornment && styles.fill,
        // Adressen zeigen ihr Ende (`showEnd`): Mit „…“ am Ende bliebe das nach rechts gescrollte Feld leer (2026-12-29)
        truncate && !focused && !showEnd ? styles.truncate : null,
        error ? styles.inputError : null,
        // Aktives Feld mit kräftigerem Rand; das Innere rückt um die Differenz ein, damit nichts springt
        focused || hinted ? styles.inputFocused : null,
        { borderColor, color: tone.primary },
        // In der Zeile mit „Anzeigen“: Rand und Fläche trägt die Zeile, die Eingabe füllt den Rest
        adornment ? [styles.inputInRow, { minHeight: 44 - 2 * edge }] : null,
      ]}
    />
  );
  const boxed = adornment ? (
    <View
      style={[
        styles.inputBox,
        fill && styles.fill,
        error ? styles.inputError : null,
        focused || hinted ? styles.inputBoxFocused : null,
        { borderColor },
      ]}
    >
      {input}
      {adornment}
    </View>
  ) : (
    input
  );
  return (
    <View style={[styles.field, fill && styles.fill]} ref={viewRef}>
      {/* Beschriftung und „Gespeichert“ in einer Zeile (Maria Arkadieff, 2026-12-30: „jedes Item … flex oder grid“) */}
      <View style={styles.labelRow}>
        <Text style={[styles.fieldLabel, styles.labelText]} numberOfLines={truncate ? 1 : undefined}>
          {label}
          {required ? <RequiredMark /> : null}
        </Text>
        {saveState ? (
          <View pointerEvents="none">
            <SaveMark state={saveState} />
          </View>
        ) : null}
      </View>
      {/* Ohne `inside` bleibt die Eingabe ohne Hülle, damit `fill` und die Breiten wie bisher wirken */}
      {inside ? (
        <View>
          {boxed}
          <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>{inside}</View>
        </View>
      ) : (
        boxed
      )}
      {helper ? (
        <Text style={[styles.helper, error ? styles.helperError : hinted ? nudgeStyles.hint : null]}>{helper}</Text>
      ) : (
        helperNode ?? null
      )}
    </View>
  );
}

/**
 * Figma „Chip“ (Selected?). Ein Chip für die ganze App (Daria, 2026-11-30: „Ja“ zu einer gemeinsamen Höhe): 44 hoch wie
 * `size.touchTarget`, damit jeder Chip ohne Zielhilfe sicher zu treffen ist.
 * Mit `selected` eine Auswahl (Radio), ohne `selected` ein kleiner Knopf, z. B. „Trennen“ neben „Verbunden“.
 * `active`: Knopf hervorgehoben in der Akzentfarbe, z. B. offene Einrichtung beim Weiterposten.
 * `iconEnd`: Pfeil hinter der Beschriftung, wenn der Chip weiterführt.
 */
export function Chip({
  label,
  selected,
  active,
  iconEnd,
  link,
  noTranslate,
  onPress,
  variant = 'default',
  labelStyle,
  accessibilityLabel,
  style,
  children,
}: {
  label: string;
  selected?: boolean;
  active?: boolean;
  iconEnd?: IconName;
  link?: boolean;
  noTranslate?: boolean;
  onPress: () => void;
  /**
   * `sheet` (2026-12-08, vorher im Text-Editor nachgebaut): kleiner, 36 hoch mit Haarlinie, gewählt in den Farben des
   * Blatts (Papier, Tinte), wie die Schrift- und Ausrichtungswahl über dem Blatt.
   */
  variant?: 'default' | 'sheet';
  /** Schrift der Beschriftung, z. B. die Schrift, die der Chip zur Wahl stellt */
  labelStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  /** Maße, die der Container setzt (Ausrichtungsknöpfe: feste Breite) */
  style?: StyleProp<ViewStyle>;
  /** Statt der Beschriftung, z. B. gezeichnete Zeilen; `label` bleibt dann der Name für den Screenreader */
  children?: ReactNode;
}) {
  // Gewählt in der Akzentfarbe des Bereichs: lila, in „Me & Myself“ gelb (Daria, 2026-11-13)
  const accent = useAccentColor();
  const line = useSpaceText().primary;
  const choice = selected !== undefined;
  const on = choice ? selected : !!active;
  if (variant === 'sheet') {
    return (
      <Pressable
        // Ohne `selected` ein Knopf (z. B. „Sticker aufkleben“ neben der Ausrichtung), sonst eine Wahl
        accessibilityRole={choice ? 'radio' : 'button'}
        accessibilityState={choice ? { selected } : undefined}
        accessibilityLabel={accessibilityLabel ?? (children ? label : undefined)}
        onPress={onPress}
        style={[styles.sheetChip, on && styles.sheetChipSelected, style]}
      >
        {children ?? (
          <Text noTranslate={noTranslate} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sheetChipText, labelStyle, on && styles.sheetChipTextSelected]}>
            {label}
          </Text>
        )}
      </Pressable>
    );
  }
  const ink = on ? color.bg.screen : color.text.primary;
  return (
    <Pressable
      accessibilityRole={choice ? 'radio' : link ? 'link' : 'button'}
      accessibilityState={choice ? { selected } : undefined}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, { borderColor: line }, on && { backgroundColor: accent, borderColor: accent }, !choice && pressed && styles.chipPressed, style]}
    >
      {children ?? <Text noTranslate={noTranslate} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[text.body, { color: ink }, labelStyle]}>{label}</Text>}
      {iconEnd ? <Icon name={iconEnd} size={14} color={ink} /> : null}
    </Pressable>
  );
}

/**
 * Zustand in einer Zeile (2026-12-08, vorher in Kalender und Weiterposten je kopiert): grüner Punkt für „eingerichtet“,
 * der Zustand in Worten und rechts ein Chip für die Handlung dazu („Trennen“, „Link kopieren“). Ohne `dot` steht nur
 * der Name (Telegram-Kanäle), mit `caption` in kleiner Schrift unter einem Namen (verbundener Kalender).
 */
export function StatusRow({
  label,
  dot = true,
  lit = true,
  caption,
  noTranslate,
  action,
  actionActive,
  onAction,
}: {
  label: string;
  dot?: boolean;
  /**
   * Lampe aus: Punkt nur als Umriss, z. B. „Nicht verbunden“ (Maria, 20.12.2026: „es braucht halt die kleine grüne
   * Lampe, die nicht leuchtet“). Der Schalter daneben darf an sein, die Lampe sagt, ob es wirkt.
   */
  lit?: boolean;
  caption?: boolean;
  noTranslate?: boolean;
  action?: string;
  actionActive?: boolean;
  onAction?: () => void;
}) {
  return (
    <View style={styles.status}>
      {dot ? <View style={[styles.statusDot, !lit && styles.statusDotOff]} /> : null}
      <Text noTranslate={noTranslate} style={caption ? styles.statusCaption : styles.statusText}>
        {label}
      </Text>
      {action && onAction ? <Chip label={action} active={actionActive} onPress={onAction} /> : null}
    </View>
  );
}

export function ChipGroup({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.chipGroup} accessibilityRole="radiogroup">
      {children}
    </View>
  );
}

/** Kennzeichnung für Pflichtangaben: Stern in der Akzentfarbe des Themes */
export function RequiredMark() {
  // Farbe des Themes (Daria, 2026-11-14): Lila, in Happy Gelb, in Functional Grün
  const accent = useAccentColor();
  return (
    <Text style={{ color: accent }} accessibilityLabel={t('Pflichtfeld')}>
      {' *'}
    </Text>
  );
}

/**
 * Figma „SwitchRow“ mit dem System-Switch (Figma „Switch“ entspricht dem Plattformmuster).
 *
 * Regel für Schalter (Daria, 2026-11-23, UX/UI-Regeln › Schalter): Die Beschreibung sagt, was gerade gilt. Was es erst
 * mit eingeschaltetem Schalter gibt (Fragen zum Ablauf, Felder, Einrichtung, weitere Schalter), steht in `children` und
 * erscheint nur, solange er an ist und wirkt. So steht keine Frage unter einem Schalter, den sie gerade nicht betrifft.
 * Ausgegraut (`disabled`) sagt die Beschreibung, warum.
 */
/**
 * Einrückung unter Schaltern (Daria, 2026-11-24: „das Input Feld in der Insta Einrichtung [war] nicht nach rechts
 * verschoben“, dann „Padding“): Nur die Zeile eines Unter-Schalters rückt ein, damit er als Teil des oberen Schalters
 * lesbar ist. Felder, Knöpfe, Anleitungen und Fragen stehen immer bündig mit dem Rand der Seite, auch unter einem
 * Unter-Schalter, wie bei der Einrichtung des Weiterpostens.
 */
const InSwitch = createContext(false);

/** Polster oben und unten an jeder Schalterzeile, auch in FeatureSwitches: eine Zeile, ein Maß */
export const SWITCH_ROW_PADDING = space[4];

/** Name einer Zeile, dahinter „✓ Gespeichert“ (SaveMark), solange `saveState` gesetzt ist; ohne bleibt nur der Name */
function LabelWithMark({ saveState, style, children }: { saveState?: SaveState; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  if (!saveState) return style ? <View style={style}>{children}</View> : <>{children}</>;
  return (
    <View style={[styles.labelWithMark, style]}>
      {children}
      <SaveMark state={saveState} />
    </View>
  );
}

export function SwitchRow({
  label,
  description,
  value,
  onValueChange,
  onDescriptionPress,
  required,
  disabled,
  whyDisabled,
  onLabelPress,
  expanded,
  lamp,
  details,
  trailing,
  dimmed,
  locked,
  indent,
  noTranslate,
  toggleLabel,
  saveState,
  style,
  children,
}: {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  /** Macht die Beschreibung zum Link, zum Beispiel „Datenschutz lesen“. */
  onDescriptionPress?: () => void;
  /** Pflichtangabe: Stern hinter der Bezeichnung */
  required?: boolean;
  /** Ausgegraut: Der Schalter wirkt gerade nicht; ein Tipp auf die Zeile ruft `whyDisabled` (2026-11-23) */
  disabled?: boolean;
  whyDisabled?: () => void;
  /**
   * Varianten (2026-12-08, Bestandsaufnahme Komponenten: Kalender, Weiterposten und Funktionen bauten die Zeile selbst):
   * `onLabelPress` macht Name und Beschreibung antippbar, z. B. für die Einstellungen einer Plattform, `expanded` sagt
   * dem Screenreader, ob sie offen sind. Der Schalter schaltet weiter nur an und aus (Daria, 2026-11-09).
   */
  onLabelPress?: () => void;
  expanded?: boolean;
  /**
   * Lampe direkt unter dem Namen für Schalter, die erst eine Einrichtung brauchen (UX-Regel, Maria 20.12.2026): grün,
   * wenn eingerichtet oder verbunden, nur Umriss, solange nicht. `undefined`: keine Lampe.
   */
  lamp?: { lit: boolean; label: string };
  /** Weitere Zeilen unter der Beschreibung, z. B. Konto oder „Verbunden“ mit Punkt */
  details?: ReactNode;
  /** Steht zwischen Text und Schalter, z. B. der Chip „Trennen“ */
  trailing?: ReactNode;
  /** Text blass (Funktionen: was aus ist oder gerade nicht wirkt) */
  dimmed?: boolean;
  /** Schalter blass und gesperrt, der Text bleibt (Funktionen: letzter sichtbarer Modus) */
  locked?: boolean;
  /** Eingerückt unter einer anderen Zeile, ohne Unter-Schalter-Zusammenhang (verbundener Kalender) */
  indent?: boolean;
  /** Name nicht übersetzen (Plattform- und Kalendernamen) */
  noTranslate?: boolean;
  /** Name für den Screenreader am Schalter, wenn er vom sichtbaren Namen abweicht */
  toggleLabel?: string;
  /**
   * Live speichern (UX-Regeln › So speichern Formulare): „✓ Gespeichert“ direkt hinter dem Namen, wo der Blick nach dem
   * Schalten ist (Maria, 2026-12-29: „Hier ist nicht klar, ob der Prozess abgeschlossen wurde“)
   */
  saveState?: SaveState;
  /**
   * Polster und Linie der Zeile, wenn der Container sie anders setzt (2026-12-08: Weiterposten-Karte 8 statt 4 mit
   * Haarlinie, Weiterposten-Dialog ohne Polster)
   */
  style?: StyleProp<ViewStyle>;
  /** Nur bei eingeschaltetem, wirksamem Schalter darunter: Fragen, Felder, Unter-Schalter */
  children?: ReactNode;
}) {
  // Große Systemschrift (2026-12-30, „Nachrichte/nunterbre/chungen“, „exportiere/n“): Der Name wächst nur so weit, dass
  // sein längstes Wort neben den Schalter passt
  const words = useWordScale([noTranslate ? label : t(label)], text.body);
  const labelScale = words.scaleFor(words.space - TOGGLE_ROOM);
  const row = disabled ? (
    <Pressable
      onLayout={words.onSpace}
      style={[styles.switchRow, styles.switchDisabled, style]}
      onPress={whyDisabled}
      disabled={!whyDisabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: true }}
    >
      <View style={styles.texts}>
        {words.probe}
        <Text maxFontSizeMultiplier={labelScale} style={[text.body, { color: color.text.primary }]}>{label}</Text>
        {description ? <Text style={[text.caption, { color: color.text.secondary }]}>{description}</Text> : null}
      </View>
      <View pointerEvents="none">
        <Toggle label={label} value={value} onValueChange={() => {}} />
      </View>
    </Pressable>
  ) : (
    <View onLayout={words.onSpace} style={[styles.switchRow, indent && styles.switchNested, style]}>
      {words.probe}
      <Pressable
        style={({ pressed }) => [styles.texts, dimmed && styles.switchDimmed, pressed && !!onLabelPress && styles.switchLabelPressed]}
        disabled={!onLabelPress}
        accessibilityRole={onLabelPress ? 'button' : undefined}
        accessibilityState={onLabelPress ? { expanded: !!expanded } : undefined}
        accessibilityLabel={onLabelPress ? t('{label}: Einstellungen', { label }) : undefined}
        onPress={onLabelPress}
      >
        <LabelWithMark saveState={saveState}>
          <Text noTranslate={noTranslate} maxFontSizeMultiplier={labelScale} style={[text.body, { color: color.text.primary }]}>
            {label}
            {required ? <RequiredMark /> : null}
          </Text>
        </LabelWithMark>
        {lamp ? <StatusRow caption lit={lamp.lit} label={lamp.label} /> : null}
        {description ? (
          <Text
            style={[text.caption, { color: color.text.secondary }, onDescriptionPress && styles.link]}
            onPress={onDescriptionPress}
            accessibilityRole={onDescriptionPress ? 'link' : undefined}
            suppressHighlighting
          >
            {description}
          </Text>
        ) : null}
        {details}
      </Pressable>
      {trailing}
      <View style={locked && styles.switchDimmed} pointerEvents={locked ? 'none' : 'auto'}>
        <Toggle label={toggleLabel ?? label} value={value} onValueChange={onValueChange} />
      </View>
    </View>
  );
  // Nur die Zeile des Unter-Schalters rückt ein. Was darunter erscheint (Frage, Knopf, Feld), steht bündig mit dem
  // Rand der Seite wie bei der Einrichtung des Weiterpostens (Daria, 2026-11-24: „Padding“ am Knopf „Google-
  // Unternehmensprofil anlegen“ unter „Bei Google und anderen Suchmaschinen finden lassen“).
  const nested = useContext(InSwitch);
  const line = nested ? <View style={styles.switchNested}>{row}</View> : row;
  if (!children) return line;
  return (
    <View style={styles.switchWithContent}>
      {line}
      {value && !disabled ? (
        <View style={styles.switchContent}>
          <InSwitch.Provider value>{children}</InSwitch.Provider>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Auswahl statt Schalter, wenn es mehr als zwei Stufen gibt (Daria, 02.12.2026: Stufen des Schaufensters). Name, darunter
 * die Auswahl (`choice`, ein Dropdown) und die Erklärung der gewählten Stufe. Was nur bei einer Stufe gilt, steht darunter
 * wie bei SwitchRow (`showChildren`), Unter-Schalter rücken ein.
 */
export function ChoiceRow({
  label,
  description,
  choice,
  showChildren,
  saveState,
  children,
}: {
  label: string;
  description?: string;
  choice: ReactNode;
  showChildren?: boolean;
  /** Live speichern: „✓ Gespeichert“ direkt hinter dem Namen, wie bei `SwitchRow` */
  saveState?: SaveState;
  children?: ReactNode;
}) {
  return (
    <View style={styles.switchWithContent}>
      <LabelWithMark saveState={saveState} style={styles.choiceLabel}>
        <Text style={[text.body, { color: color.text.primary }]}>{label}</Text>
      </LabelWithMark>
      {choice}
      {description ? <Text style={[text.caption, { color: color.text.secondary }]}>{description}</Text> : null}
      {showChildren && children ? (
        <View style={styles.switchContent}>
          <InSwitch.Provider value>{children}</InSwitch.Provider>
        </View>
      ) : null}
    </View>
  );
}

/** Der Schalter allein, ohne Zeile; die Bezeichnung dient dem Screenreader. */
export function Toggle({ label, value, onValueChange, small }: { label: string; value: boolean; onValueChange: (value: boolean) => void; small?: boolean }) {
  // Klein (Seitenleiste des Kalenders am Desktop, Blatt F): derselbe Schalter, auf 70 % verkleinert
  if (small)
    return (
      <View style={{ width: Math.round(SWITCH_W * 0.7), height: Math.round(SWITCH_H * 0.7), alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ transform: [{ scale: 0.7 }] }}>
          <Toggle label={label} value={value} onValueChange={onValueChange} />
        </View>
      </View>
    );
  return glassControls ? (
    <GlassSwitch label={label} value={value} onValueChange={onValueChange} />
  ) : (
    <HandSwitch label={label} value={value} onValueChange={onValueChange} />
  );
}

/**
 * Schalter im Kiez-Look aus Darias Icon „Switch“ (Daria, 08.11.2026): gezeichnete Spur 56 × 32, aus dunkles Lila,
 * an Lila; der gezeichnete Knopf gleitet federnd hinüber.
 */
const HAND_W = 56;
const HAND_H = 32;
// Knopf mit gleichem Abstand oben, unten, links und rechts, an beiden Enden gleich (Daria, 2026-11-29: „Padding links
// und padding rechts zur Switch - bewusst unterschiedlich?“). Kleiner als vorher (0,78), damit sich die Linien von Knopf
// und Bahn im Aus-Zustand nicht berühren.
const HAND_KH = Math.round(HAND_H * 0.68);
const HAND_KW = Math.round(HAND_KH * ((SWITCH_KNOB.x1 - SWITCH_KNOB.x0) / (SWITCH_KNOB.y1 - SWITCH_KNOB.y0)));
const HAND_INSET = (HAND_H - HAND_KH) / 2;
const HAND_TRACK = fitShape(SWITCH_TRACK, HAND_W, HAND_H);
const HAND_KNOB = fitShape(SWITCH_KNOB, HAND_KW, HAND_KH);
const HAND_TRACK_LINE = fitShape(SWITCH_TRACK, HAND_W - stroke.primary, HAND_H - stroke.primary);
const HAND_KNOB_LINE = fitShape(SWITCH_KNOB, HAND_KW - stroke.primary, HAND_KH - stroke.primary);

/**
 * Schalter von rechts nach links (Arabisch, Hebräisch, 2026-12-30): Die Schalter legen ihren Knopf selbst mit `left`
 * und `translateX` hin. iOS und Android tauschen in dieser Richtung `left` gegen `right`, `translateX` aber nicht, dann
 * stand der Knopf neben der Bahn. Darum liegt der Schalter immer links nach rechts, und aus/an tauschen die Seiten:
 * aus rechts, an links, wie bei Apples Schalter in diesen Sprachen.
 */
const switchRtl = () => (Platform.OS === 'web' ? isRtl() : I18nManager.isRTL);

function HandSwitch({ label, value, onValueChange }: { label: string; value: boolean; onValueChange: (v: boolean) => void }) {
  // An: Akzent des Themes (Daria, 2026-11-13)
  const on = useFocusColor();
  // Aus im Farbton des Themes (Daria, 2026-11-14)
  const off = useToggleOffColor();
  const x = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(x, { toValue: value ? 1 : 0, useNativeDriver: true, friction: 7, tension: 90 }).start();
  }, [value, x]);
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onValueChange(!value)}
      hitSlop={8}
      style={[styles.handTrack, styles.ltr]}
    >
      <Svg width={HAND_W} height={HAND_H} style={StyleSheet.absoluteFill}>
        <Path d={HAND_TRACK} fill={off} />
      </Svg>
      {/* Klartext: Spur mit gezeichneter Linie in Tinte, aus wäre sie weiß auf Weiß unsichtbar (Daria, 2026-11-29:
          „Switches nicht sichtbar“). Liegt über der Füllung, damit sie auch an bleibt. */}
      {shapes.switchOutline ? (
        <Svg width={HAND_W} height={HAND_H} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Path d={HAND_TRACK_LINE} transform={`translate(${stroke.primary / 2} ${stroke.primary / 2})`} fill="none" stroke={color.text.primary} strokeWidth={stroke.primary} />
        </Svg>
      ) : null}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: x }]} pointerEvents="none">
        <Svg width={HAND_W} height={HAND_H}>
          <Path d={HAND_TRACK} fill={on} />
        </Svg>
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.handKnob,
          { transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: switchRtl() ? [HAND_W - HAND_KW - HAND_INSET, HAND_INSET] : [HAND_INSET, HAND_W - HAND_KW - HAND_INSET] }) }] },
        ]}
      >
        <Svg width={HAND_KW} height={HAND_KH}>
          {/* Dunkler Knopf in der Farbe des Hintergrunds (Daria, 2026-11-13) */}
          <Path d={HAND_KNOB} fill={color.bg.screen} />
          {/* Klartext: Knopf mit Linie, damit er auch auf der weißen Spur steht */}
          {shapes.switchOutline ? (
            <Path d={HAND_KNOB_LINE} transform={`translate(${stroke.primary / 2} ${stroke.primary / 2})`} fill="none" stroke={color.text.primary} strokeWidth={stroke.primary} />
          ) : null}
        </Svg>
      </Animated.View>
    </Pressable>
  );
}

const SWITCH_W = 56;
/** Platz des Schalters samt Abstand neben dem Namen einer `SwitchRow` */
const TOGGLE_ROOM = SWITCH_W + space[12];
const SWITCH_H = 32;
const KNOB = 26;

/**
 * Versuch (Daria, 21.10.2026): Schalter aus Liquid Glass. Die Spur ist Glas, eingeschaltet hellblau getönt,
 * der Knopf ist ein heller Glastropfen und gleitet federnd hinüber.
 */
function GlassSwitch({ label, value, onValueChange }: { label: string; value: boolean; onValueChange: (v: boolean) => void }) {
  const on = useFocusColor();
  const x = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(x, { toValue: value ? 1 : 0, useNativeDriver: true, friction: 6, tension: 80 }).start();
  }, [value, x]);
  const translateX = x.interpolate({ inputRange: [0, 1], outputRange: switchRtl() ? [SWITCH_W - KNOB - 6, 0] : [0, SWITCH_W - KNOB - 6] });
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onValueChange(!value)}
      hitSlop={8}
    >
      <Glass
        variant="regular"
        tint={value ? on : undefined}
        interactive
        style={[styles.glassTrack, styles.ltr]}
      >
        <Animated.View style={[styles.glassKnobWrap, { transform: [{ translateX }] }]}>
          <Glass variant="clear" tint="rgba(240,240,240,0.85)" style={styles.glassKnob} />
        </Animated.View>
      </Glass>
    </Pressable>
  );
}

/**
 * Figma „RadioOption“ (Selected?). `description`: Erklärsatz unter der Bezeichnung, wenn jede Option erklärt werden muss,
 * etwa die Stufen der Sichtbarkeit (Daria, 02.12.2026: „eher Radiobuttongruppe“ statt Dropdown mit Text darunter).
 */
export function RadioOption({
  label,
  description,
  selected,
  onPress,
  children,
}: {
  label: string;
  description?: string;
  selected: boolean;
  onPress: () => void;
  /**
   * Was nur bei dieser Option gilt (Schalter, Fragen, Knöpfe), erscheint direkt unter ihr, solange sie gewählt ist, in
   * der Spalte ihres Namens. So sieht man, wozu es gehört, wie unter einem eingeschalteten Schalter (SwitchRow).
   */
  children?: ReactNode;
}) {
  const accent = useAccentColor();
  // Linie in der Farbe der Schrift daneben (Daria, 2026-11-29: „unnötiger Unterschied in Farbe“), im Ton des Themes
  const line = { borderColor: useSpaceText().primary };
  const option = (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.radioOption, selected && (shapes.outlined ? { borderColor: accent } : { backgroundColor: shapes.fill })]}
    >
      <View style={[styles.radio, line, selected && { borderColor: accent }, description ? styles.radioTop : null]}>
        {selected ? <View style={[styles.dot, { backgroundColor: accent }]} /> : null}
      </View>
      {description ? (
        <View style={styles.texts}>
          <Text style={[text.body, { color: color.text.primary }]}>{label}</Text>
          <Text style={[text.caption, { color: color.text.secondary }]}>{description}</Text>
        </View>
      ) : (
        <Text style={[text.body, styles.flex, { color: color.text.primary }]}>{label}</Text>
      )}
    </Pressable>
  );
  if (!children || !selected) return option;
  return (
    <View style={styles.switchWithContent}>
      {option}
      <View style={[styles.switchContent, styles.radioContent]}>{children}</View>
    </View>
  );
}

/** Radiobutton-Gruppe: Optionen untereinander, 8 Abstand wie bei Geschlecht und Meldegrund */
export function RadioGroup({ children }: { children: ReactNode }) {
  return (
    <View accessibilityRole="radiogroup" style={styles.radioGroup}>
      {children}
    </View>
  );
}

/** Wie `RadioOption`, für Mehrfachauswahl: eckiges Kästchen mit Haken. */
export function CheckOption({
  label,
  selected,
  onPress,
  disabled,
  trailing,
  variant = 'option',
  leading,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** Ausgegraut, z. B. wenn auf der Druckbaren Visitenkarte kein Platz mehr ist (2026-11-23) */
  disabled?: boolean;
  /** Rechts in der Zeile, z. B. der Griff zum Umsortieren (Daria, 2026-11-28: „in der rechteckigen Pille“) */
  trailing?: ReactNode;
  /**
   * `option`: Kästchen vorn, gewählte Zeile mit Fläche bzw. Rahmen. `person` (2026-12-08, Freunde wählen im
   * Teilen-Dialog): Bild vorn (`leading`), Name ohne Übersetzung in einer Zeile, runde Marke hinten, Zeile ohne Fläche.
   */
  variant?: 'option' | 'person';
  leading?: ReactNode;
}) {
  const accent = useAccentColor();
  const line = { borderColor: useSpaceText().primary };
  if (variant === 'person') {
    return (
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected }}
        onPress={onPress}
        style={({ pressed }) => [styles.personOption, pressed && styles.personPressed]}
      >
        {leading}
        <Text noTranslate style={[text.body, styles.flex, { color: color.text.primary }]} numberOfLines={1}>
          {label}
        </Text>
        <View style={[styles.personMark, selected && { backgroundColor: accent, borderColor: accent }]}>
          {selected ? <Icon name="check" size={14} color={color.text.onAccent} /> : null}
        </View>
      </Pressable>
    );
  }
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected, disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      style={[styles.radioOption, selected && (shapes.outlined ? { borderColor: accent } : { backgroundColor: shapes.fill }), disabled && styles.switchDisabled]}
    >
      <View style={[styles.checkbox, line, selected && { borderColor: accent, backgroundColor: accent }]}>
        {selected ? <Icon name="check" size={14} color={color.bg.screen} /> : null}
      </View>
      <Text style={[text.body, styles.flex, { color: color.text.primary }]}>{label}</Text>
      {trailing}
    </Pressable>
  );
}

/** Figma „CopyField“: Wert mit Kopieren-Button. `hideLabel`: Bezeichnung nur für Screenreader, z. B. wenn die Überschrift darüber reicht. */
export function CopyField({
  label,
  value,
  hideLabel = false,
  style,
}: {
  label: string;
  value: string;
  hideLabel?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <View style={[styles.copyField, style]}>
      <View style={styles.texts}>
        {hideLabel ? null : <Text style={[text.caption, { color: color.text.secondary }]}>{label}</Text>}
        <Text style={[text.body, { color: color.text.primary }]} selectable>
          {value}
        </Text>
      </View>
      <IconButton
        icon={copied ? 'check' : 'copy'}
        accessibilityLabel={t('{label} kopieren', { label })}
        onPress={async () => {
          await Clipboard.setStringAsync(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      />
    </View>
  );
}


const styles = themed(() => StyleSheet.create({
  // Inhalt eines eingeschalteten Schalters: gleicher Abstand wie zwischen Zeilen, Unter-Schalter leicht eingerückt
  // Unter-Schalter stehen so dicht wie Geschwister: 4 + 8 + 4 = 16
  switchWithContent: { gap: space[8] },
  switchContent: { gap: space[12] },
  switchNested: { paddingLeft: space[16] },
  choiceLabel: { paddingTop: SWITCH_ROW_PADDING },
  labelWithMark: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[8] },
  switchDisabled: { opacity: 0.45 },
  handTrack: { width: HAND_W, height: HAND_H },
  handKnob: { position: 'absolute', left: 0, top: (HAND_H - HAND_KH) / 2 },
  // Im Web kennt React Native Web `direction` nicht und warnt nur; dort wirkt es ohnehin nicht (wie in Segments)
  ltr: Platform.OS === 'web' ? {} : { direction: 'ltr' },
  flex: { flex: 1 },
  link: { textDecorationLine: 'underline', color: color.text.primary },
  // Label nah am Feld (Daria, 2026-11-23: Abstand zentral leicht verringern)
  field: { gap: space[2] },
  fieldLabel: { ...text.caption, color: color.text.secondary },
  // Beschriftung links, „Gespeichert“ rechts auf ihrer Mittellinie; beide in Größe `caption`, die Zeile wird nicht höher
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[8] },
  labelText: { flexShrink: 1, minWidth: 0 },
  input: {
    ...text.body,
    color: color.text.primary,
    minHeight: 44,
    paddingHorizontal: space[12],
    paddingVertical: space[12],
    borderWidth: fields.line,
    borderRadius: radius.sm,
    ...(shapes.outlined ? null : { backgroundColor: shapes.fill }),
  },
  inputMultiline: { minHeight: 88, textAlignVertical: 'top' },
  // Feld mit „Anzeigen“ oder Zeichen am Ende: Rahmen und Fläche wie `input`, Eingabe und Knopf nebeneinander
  inputBox: {
    flexDirection: 'row',
    alignItems: 'stretch',
    minHeight: 44,
    borderWidth: fields.line,
    borderRadius: radius.sm,
    ...(shapes.outlined ? null : { backgroundColor: shapes.fill }),
  },
  inputBoxFocused: { borderWidth: stroke.focus },
  inputInRow: { flex: 1, minWidth: 0, borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent', paddingRight: 0 },
  // Rechte Kante des Zeichens 12 vom äußeren Rand, wie vorher
  end: { justifyContent: 'center' },
  // Knopf so hoch wie das Feld, mindestens 44 breit, Schrift 12 vom äußeren Rand
  reveal: { minWidth: 44, paddingLeft: space[12], justifyContent: 'center', alignItems: 'flex-end' },
  revealText: { ...text.caption, color: color.text.secondary },
  fill: { flex: 1 },
  // Im Browser kürzt `text-overflow` mit „…“; in der App schneidet das einzeilige Feld am Rand ab
  truncate: Platform.OS === 'web' ? ({ textOverflow: 'ellipsis' } as object) : {},
  inputFocused: {
    borderWidth: stroke.focus,
    paddingHorizontal: space[12] - (stroke.focus - fields.line),
    paddingVertical: space[12] - (stroke.focus - fields.line),
  },
  // Fehler: Feld hebt sich mit heller Fläche ab, der Text bleibt gut lesbar
  inputError: { backgroundColor: color.bg.surface },
  helper: { ...text.caption, color: color.text.secondary },
  helperError: { color: color.accent.error },
  chipGroup: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8] },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
    minHeight: size.touchTarget,
    paddingHorizontal: space[16],
    paddingVertical: space[12],
    borderRadius: radius.full,
    borderWidth: fields.line,
    borderColor: fields.inkLine ? color.text.primary : color.text.secondary,
    ...(shapes.outlined ? null : { borderColor: 'transparent', backgroundColor: shapes.fill }),
    justifyContent: 'center',
  },
  chipPressed: { opacity: 0.7 },
  sheetChip: {
    paddingHorizontal: space[12],
    height: 36,
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: color.line.hairline,
  },
  sheetChipSelected: { backgroundColor: color.sheet.paper, borderColor: color.sheet.paper },
  sheetChipText: { ...text.body, color: color.text.primary },
  sheetChipTextSelected: { color: color.sheet.ink },
  glassTrack: { width: SWITCH_W, height: SWITCH_H, borderRadius: SWITCH_H / 2, justifyContent: 'center' },
  glassKnobWrap: { position: 'absolute', left: 3, top: (SWITCH_H - KNOB) / 2 },
  glassKnob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2 },
  // Maße wie die Zeilen auf „Funktionen“ (Daria, 2026-12-02: „Abstand zwischen Items muss etwas kleiner sein als der
  // Abstand zu der Überschrift“): 4 + 8 (FieldGroup) + 4 = 16 zwischen Zeilen, 20 von der Überschrift zur ersten Zeile.
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space[12], paddingVertical: SWITCH_ROW_PADDING },
  texts: { flex: 1, gap: space[2] },
  // Blass wie bisher auf „Funktionen“ (0,5), gedrückter Name wie bisher beim Weiterposten (0,7)
  status: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  // Klartext: Farbpunkt mit Linie in Tinte wie die Icons (Daria, 02.12.2026: „need black stroke“)
  // Lampe „Verbindung steht“ (Maria, 20.12.2026: „die kleine grüne Lampe“): in jedem Look dasselbe Grün, das der
  // Herzen in den Augen des Katers; aus nur als Umriss (`statusDotOff`)
  statusDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.green, ...(shapes.inkOutline ? { borderWidth: stroke.primary, borderColor: color.text.primary } : null) },
  statusDotOff: { backgroundColor: 'transparent', borderWidth: stroke.primary, borderColor: color.text.secondary },
  statusText: { ...text.body, color: color.text.primary, flex: 1 },
  statusCaption: { ...text.caption, color: color.text.secondary },
  switchDimmed: { opacity: 0.5 },
  switchLabelPressed: { opacity: 0.7 },
  radioOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[12],
    minHeight: 48,
    padding: space[12],
    borderRadius: radius.md,
    borderWidth: fields.line,
    borderColor: 'transparent',
    // Ohne Kasten, die gewählte Option trägt ihren Rahmen
    backgroundColor: 'transparent',
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: radius.full,
    borderWidth: fields.controlLine,
    borderColor: color.text.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Mit Erklärsatz steht der Kreis auf Höhe der ersten Zeile, nicht in der Mitte des Textblocks
  radioTop: { alignSelf: 'flex-start' },
  radioGroup: { gap: space[8] },
  // Spalte des Namens: Polster 12 + Kreis 20 + Abstand 12
  radioContent: { paddingLeft: space[12] + 20 + space[12] },
  dot: { width: 10, height: 10, borderRadius: radius.full },
  personOption: { flexDirection: 'row', alignItems: 'center', gap: space[12], paddingVertical: space[8] },
  personPressed: { opacity: 0.7 },
  personMark: {
    width: 22,
    height: 22,
    borderRadius: radius.full,
    borderWidth: stroke.primary,
    borderColor: color.line.section,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: radius.sm,
    borderWidth: fields.controlLine,
    borderColor: color.text.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[8],
    paddingVertical: space[8],
    paddingLeft: space[12],
    paddingRight: space[4],
    borderRadius: radius.md,
    backgroundColor: color.bg.surface,
  },
}));

/** Feld-Stile, die auch die Foto-Felder in KiezCoins nutzen (src/components/PhotoFields.tsx) */
export { styles as formStyles };

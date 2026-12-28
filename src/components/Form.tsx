import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { isTouchWeb } from '../lib/touchWeb';
import { useKeyboardHeight } from '@kiezcoins/ui/components/Keyboard';
import { Alert, Animated, Linking, Platform, Pressable, StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Text } from '@kiezcoins/ui/components/T';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';

import type { ImageSource } from '../data/types';
import { MAX_VIDEO_BYTES, MAX_VIDEO_SECONDS, posterOf, videoOf, withVideo } from '../data/video';
import { PHOTO_CAPTION_MAX } from '../data/captions';
import { videoPoster } from '../lib/videoPoster';
import { themed, color, radius, size, space, stroke, text, withAlpha, shapes, fields, palette } from '@kiezcoins/ui/theme/tokens';
import { useAccentColor, useFocusColor, useSpaceText, useToggleOffColor } from '@kiezcoins/ui/theme/signal';
import { BlurView } from 'expo-blur';
import { Glass, glassControls } from '@kiezcoins/ui/components/Glass';
import { fitShape, SWITCH_KNOB, SWITCH_TRACK } from '@kiezcoins/ui/components/handSwitch';
import { nudgeStyles, useNextField, type Nudge } from '@kiezcoins/ui/components/Nudge';
import { Icon, type IconName } from '@kiezcoins/ui/components/icons/Icon';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { t } from '@kiezcoins/sprache/texts';
import { appLook } from '@kiezcoins/ui/theme/look';
import { DropRing, useImageDrop } from './ImageDrop';
import { SaveMark, type SaveState } from '@kiezcoins/ui/components/SaveMark';
import { usePhotoCrop } from './PhotoCropper';
import { PlayBadge } from './PlayBadge';
import { FEED_POST_MAX_WIDTH } from '@kiezcoins/ui/theme/layout';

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
  const inside = canReveal ? (
    <>
      {insideProp}
      <Pressable
        style={({ pressed }) => [styles.reveal, pressed && styles.switchLabelPressed]}
        onPress={() => setRevealed((r) => !r)}
        accessibilityRole="button"
        accessibilityLabel={t(revealed ? '{label} verbergen' : '{label} anzeigen', { label: t(label) })}
      >
        <Text style={styles.revealText}>{revealed ? 'Verbergen' : 'Anzeigen'}</Text>
      </Pressable>
    </>
  ) : end ? (
    <>
      {insideProp}
      <View pointerEvents="box-none" style={styles.end}>{end}</View>
    </>
  ) : (
    insideProp
  );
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
  // Texts samt Innenabstand, dazu der Rand. Die gemeldete contentSize ist nie kleiner als das Feld selbst; nach dem
  // Ausschneiden eines langen Texts schrumpfte das Feld deshalb in 4-px-Schritten, ein Rendern pro Schritt, bis React
  // abbrach (Fehler #185, Absturz beim Ausschneiden, Daria 01.12.2026). Gemessen wird auch bei jeder Änderung, weil
  // contentSize beim Schrumpfen nicht mehr gemeldet wird.
  const fitHeight = (reported?: number) => {
    const node = inputRef.current as unknown as HTMLTextAreaElement | null;
    let next = reported;
    if (node?.style && typeof node.scrollHeight === 'number') {
      const { height, minHeight } = node.style;
      node.style.height = '0px';
      node.style.minHeight = '0px';
      next = node.scrollHeight + (node.offsetHeight - node.clientHeight);
      node.style.height = height;
      node.style.minHeight = minHeight;
    }
    if (next === undefined) return;
    const h = next;
    // Hysterese: Rundungsabweichungen der Pixeldichte (±1–2 px) lösen kein neues Rendern aus
    setContentHeight((prev) => (Math.abs(h - prev) > 2 ? h : prev));
  };
  const input = (
    <TextInput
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
      onContentSizeChange={
        multiline && Platform.OS === 'web'
          ? (e) => fitHeight(Math.round(e.nativeEvent.contentSize.height) + 2)
          : undefined
      }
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
        fill && styles.fill,
        canReveal && styles.inputReveal,
        !canReveal && end ? styles.inputEnd : null,
        truncate && !focused ? styles.truncate : null,
        error ? styles.inputError : null,
        // Aktives Feld mit kräftigerem Rand; das Innere rückt um die Differenz ein, damit nichts springt
        focused || hinted ? styles.inputFocused : null,
        { borderColor, color: tone.primary },
      ]}
    />
  );
  return (
    <View style={[styles.field, fill && styles.fill]} ref={viewRef}>
      <Text style={styles.fieldLabel} numberOfLines={truncate ? 1 : undefined}>
        {label}
        {required ? <RequiredMark /> : null}
      </Text>
      {saveState ? (
        <View style={styles.saveMark} pointerEvents="none">
          <SaveMark state={saveState} />
        </View>
      ) : null}
      {/* Ohne `inside` bleibt die Eingabe ohne Hülle, damit `fill` und die Breiten wie bisher wirken */}
      {inside ? (
        <View>
          {input}
          <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>{inside}</View>
        </View>
      ) : (
        input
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
          <Text noTranslate={noTranslate} style={[styles.sheetChipText, labelStyle, on && styles.sheetChipTextSelected]}>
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
      {children ?? <Text noTranslate={noTranslate} style={[text.body, { color: ink }, labelStyle]}>{label}</Text>}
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
   * Polster und Linie der Zeile, wenn der Container sie anders setzt (2026-12-08: Weiterposten-Karte 8 statt 4 mit
   * Haarlinie, Weiterposten-Dialog ohne Polster)
   */
  style?: StyleProp<ViewStyle>;
  /** Nur bei eingeschaltetem, wirksamem Schalter darunter: Fragen, Felder, Unter-Schalter */
  children?: ReactNode;
}) {
  const row = disabled ? (
    <Pressable
      style={[styles.switchRow, styles.switchDisabled, style]}
      onPress={whyDisabled}
      disabled={!whyDisabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: true }}
    >
      <View style={styles.texts}>
        <Text style={[text.body, { color: color.text.primary }]}>{label}</Text>
        {description ? <Text style={[text.caption, { color: color.text.secondary }]}>{description}</Text> : null}
      </View>
      <View pointerEvents="none">
        <Toggle label={label} value={value} onValueChange={() => {}} />
      </View>
    </Pressable>
  ) : (
    <View style={[styles.switchRow, indent && styles.switchNested, style]}>
      <Pressable
        style={({ pressed }) => [styles.texts, dimmed && styles.switchDimmed, pressed && !!onLabelPress && styles.switchLabelPressed]}
        disabled={!onLabelPress}
        accessibilityRole={onLabelPress ? 'button' : undefined}
        accessibilityState={onLabelPress ? { expanded: !!expanded } : undefined}
        accessibilityLabel={onLabelPress ? t('{label}: Einstellungen', { label }) : undefined}
        onPress={onLabelPress}
      >
        <Text noTranslate={noTranslate} style={[text.body, { color: color.text.primary }]}>
          {label}
          {required ? <RequiredMark /> : null}
        </Text>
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
  children,
}: {
  label: string;
  description?: string;
  choice: ReactNode;
  showChildren?: boolean;
  children?: ReactNode;
}) {
  return (
    <View style={styles.switchWithContent}>
      <Text style={[text.body, styles.choiceLabel, { color: color.text.primary }]}>{label}</Text>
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
export function Toggle({ label, value, onValueChange }: { label: string; value: boolean; onValueChange: (value: boolean) => void }) {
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
      style={styles.handTrack}
    >
      <Svg width={HAND_W} height={HAND_H} style={StyleSheet.absoluteFill}>
        <Path d={HAND_TRACK} fill={off} />
      </Svg>
      {/* Klartext: Spur mit gezeichneter Linie in Tinte, aus wäre sie weiß auf Weiß unsichtbar (Daria, 2026-11-29:
          „Switches nicht sichtbar“). Liegt über der Füllung, damit sie auch an bleibt. */}
      {shapes.inkOutline ? (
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
          { transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [HAND_INSET, HAND_W - HAND_KW - HAND_INSET] }) }] },
        ]}
      >
        <Svg width={HAND_KW} height={HAND_KH}>
          {/* Dunkler Knopf in der Farbe des Hintergrunds (Daria, 2026-11-13) */}
          <Path d={HAND_KNOB} fill={color.bg.screen} />
          {/* Klartext: Knopf mit Linie, damit er auch auf der weißen Spur steht */}
          {shapes.inkOutline ? (
            <Path d={HAND_KNOB_LINE} transform={`translate(${stroke.primary / 2} ${stroke.primary / 2})`} fill="none" stroke={color.text.primary} strokeWidth={stroke.primary} />
          ) : null}
        </Svg>
      </Animated.View>
    </Pressable>
  );
}

const SWITCH_W = 56;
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
  const translateX = x.interpolate({ inputRange: [0, 1], outputRange: [0, SWITCH_W - KNOB - 6] });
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
        style={styles.glassTrack}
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

type PhotoPickerProps = {
  photo?: ImageSource;
  /** Im Fehlerzustand steht hier die Fehlermeldung (Figma: „Bitte füge ein Foto hinzu.“) */
  hint: string;
  /** Pflichtfoto fehlt: Rand und Hinweis in der Fehlerfarbe, damit der Fehler sichtbar ist */
  error?: boolean;
  onChange: (photo: ImageSource) => void;
};

/** Seitenverhältnis eines Fotos im Feed: Karte so breit wie ein Post (ohne Rand) und 360 hoch (ChallengePost) */
export const POST_PHOTO_ASPECT = (FEED_POST_MAX_WIDTH - 2 * space[16]) / 360;

/** Figma „PhotoPicker“ (Empty, Filled). Öffnet Kamera oder Mediathek (expo-image-picker). */
/**
 * Kamera oder Mediathek öffnen und das gewählte Foto zurückgeben.
 * `square`: Zuschnitt auf ein Quadrat (Profilbild). `onRemove`: zusätzlich „Foto entfernen“ anbieten.
 * `video`: auch Videos anbieten (Videos in Posts, Maria Arkadieff, 2026-12-22). Ein Video kommt als Standbild mit
 * angehängtem Video zurück (`withVideo`), höchstens 120 Sekunden und 50 MB.
 */
export function choosePhoto(
  onPicked: (photo: ImageSource) => void,
  {
    square,
    onRemove,
    title = 'Foto hinzufügen',
    extra,
    video,
  }: {
    square?: boolean;
    onRemove?: () => void;
    title?: string;
    /** Weitere Wahl im Menü, z. B. „Ausschnitt ändern“ */
    extra?: { text: string; onPress: () => void };
    video?: boolean;
  } = {},
) {
  async function pick(source: 'camera' | 'library', kind: 'image' | 'video' | 'any' = 'image') {
    const permission =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      if (!permission.canAskAgain) deniedHint(source);
      return;
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: kind === 'video' ? ['videos'] : kind === 'any' ? ['images', 'videos'] : ['images'],
      quality: 0.8,
      // Im Browser setzt `back` das Attribut capture="environment": So öffnet Android direkt die Rückkamera.
      ...(source === 'camera' ? { cameraType: ImagePicker.CameraType.back } : null),
      ...(square ? { allowsEditing: true, aspect: [1, 1] as [number, number] } : null),
      ...(kind === 'image'
        ? null
        : {
            videoMaxDuration: MAX_VIDEO_SECONDS,
            // iOS rechnet gewählte Videos auf 960 × 540 um (H.264, .mp4): So bleiben 120 Sekunden unter 50 MB.
            // Android und Browser rechnen nicht um, dort prüft `pickedVideo` die Größe.
            videoExportPreset: ImagePicker.VideoExportPreset.H264_960x540,
          }),
    };
    const result =
      source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return;
    if (asset.type === 'video') {
      const picked = await pickedVideo(asset);
      if (picked) onPicked(picked);
      return;
    }
    onPicked({ uri: asset.uri });
  }
  // Web: Die Kamera-Option erscheint nur auf Touch-Geräten. Die Android-Fotoauswahl zeigt seit Android 14 keine Kamera mehr.
  const offersCamera =
    Platform.OS !== 'web' || (typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches);
  if (!offersCamera && !onRemove && !extra) {
    pick('library', video ? 'any' : 'image');
    return;
  }
  Alert.alert(title, undefined, [
    ...(offersCamera ? [{ text: 'Foto aufnehmen', onPress: () => pick('camera') }] : []),
    ...(offersCamera && video ? [{ text: 'Video aufnehmen', onPress: () => pick('camera', 'video') }] : []),
    video
      ? { text: 'Foto oder Video auswählen', onPress: () => pick('library', 'any') }
      : { text: 'Foto auswählen', onPress: () => pick('library') },
    ...(extra ? [extra] : []),
    ...(onRemove ? [{ text: 'Foto entfernen', style: 'destructive' as const, onPress: onRemove }] : []),
    { text: 'Abbrechen', style: 'cancel' as const },
  ]);
}

/**
 * Erlaubnis einmal abgelehnt: Das System fragt nicht mehr, der Knopf täte sonst nichts. Hinweis mit dem Weg in die
 * Einstellungen, wie bei „Gesicht zeigen“ (Generalprobe iOS, 2026-12-23).
 */
function deniedHint(source: 'camera' | 'library') {
  if (Platform.OS === 'web') return;
  Alert.alert(
    source === 'camera' ? t('Kamera nicht erlaubt') : t('Fotos nicht erlaubt'),
    source === 'camera'
      ? t('Du kannst die Kamera in den Einstellungen Deines Handys für KiezCoins erlauben.')
      : t('Du kannst den Zugriff auf Deine Fotos in den Einstellungen Deines Handys für KiezCoins erlauben.'),
    [
      { text: t('Abbrechen'), style: 'cancel' },
      { text: t('Einstellungen öffnen'), onPress: () => void Linking.openSettings() },
    ],
  );
}

/** Gewähltes Video prüfen und mit Standbild zurückgeben. Zu lang, zu groß oder unlesbar: Hinweis und `undefined`. */
async function pickedVideo(asset: ImagePicker.ImagePickerAsset): Promise<ImageSource | undefined> {
  // Im Browser liefert expo-image-picker die Länge in Sekunden, in der App in Millisekunden
  const seconds = asset.duration ? (Platform.OS === 'web' ? asset.duration : asset.duration / 1000) : undefined;
  if (seconds && seconds > MAX_VIDEO_SECONDS + 0.5) {
    Alert.alert(
      t('Video zu lang'),
      t('Ein Video darf höchstens {n} Sekunden lang sein. Deins ist {s} Sekunden lang. Kürze das Video in Deiner Fotos-App und wähle es noch einmal aus.', {
        n: MAX_VIDEO_SECONDS,
        s: Math.round(seconds),
      }),
    );
    return undefined;
  }
  const bytes = asset.fileSize ?? asset.file?.size;
  if (bytes && bytes > MAX_VIDEO_BYTES) {
    Alert.alert(
      t('Video zu groß'),
      t('Ein Video darf höchstens {n} MB groß sein. Deins hat {s} MB. Nimm es mit geringerer Auflösung auf oder kürz es.', {
        n: Math.round(MAX_VIDEO_BYTES / 1024 / 1024),
        s: Math.round(bytes / 1024 / 1024),
      }),
    );
    return undefined;
  }
  try {
    const poster = await videoPoster(asset.uri, seconds);
    return withVideo({ uri: poster.uri, width: poster.width, height: poster.height }, {
      uri: asset.uri,
      type: asset.mimeType ?? undefined,
      duration: seconds,
    });
  } catch (error) {
    Alert.alert(t('Video nicht lesbar'), `${t('Aus dem Video ließ sich kein Standbild machen.')} ${(error as Error).message}`);
    return undefined;
  }
}

/** Weitere Fotos als kleine Kacheln: antippen entfernt, „+“ fügt hinzu (bis `max`). */
export function ExtraPhotos({
  photos,
  max = 2,
  onAdd,
  onRemove,
  video,
}: {
  photos: ImageSource[];
  max?: number;
  onAdd: (photo: ImageSource) => void;
  onRemove: (index: number) => void;
  /** Auch ein Video anbieten (`choosePhoto`), solange der Post weniger als zwei hat */
  video?: boolean;
}) {
  const tone = useSpaceText();
  const accent = useFocusColor();
  // Browser: Bilder auf die „+“-Kachel ziehen füllt die freien Plätze (ImageDrop.tsx)
  const drop = useImageDrop((dropped) => dropped.slice(0, max - photos.length).forEach(onAdd));
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{video || photos.some((p) => videoOf(p)) ? t('Weitere Fotos oder Videos (optional, bis zu {max})', { max }) : t('Weitere Fotos (optional, bis zu {max})', { max })}</Text>
      <View style={styles.extraRow}>
        {photos.map((photo, i) => (
          <Pressable
            key={i}
            accessibilityRole="button"
            accessibilityLabel={videoOf(photo) ? t('Video {i} entfernen', { i: i + 2 }) : t('Foto {i} entfernen', { i: i + 2 })}
            onPress={() => onRemove(i)}
            style={styles.extraTile}
          >
            <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" />
            {videoOf(photo) ? <PlayBadge size={28} /> : null}
            <View style={styles.extraRemove}>
              <Icon name="close" size={12} color={color.text.primary} />
            </View>
          </Pressable>
        ))}
        {photos.length < max ? (
          <Pressable
            ref={drop.dropRef}
            accessibilityRole="button"
            accessibilityLabel={t('Weiteres Foto hinzufügen')}
            onPress={() => choosePhoto(onAdd, { video })}
            style={[
              styles.extraTile,
              styles.extraAdd,
              { borderColor: tone.secondary },
              drop.dragging ? [styles.photoPickerPressed, { borderColor: accent }] : null,
            ]}
          >
            <Icon name="plus" size={18} color={tone.secondary} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Bildunterschrift je Foto (Maria Arkadieff, 2026-12-23): ab zwei Fotos eine Zeile je Foto, links das Foto klein
 * daneben, damit klar ist, welche Unterschrift wohin gehört. Optional; die Ansicht zeigt sie unter dem Foto.
 */
export function PhotoCaptions({
  photos,
  captions,
  onChange,
}: {
  /** Alle Fotos in ihrer Reihenfolge: Hauptfoto, dann die weiteren */
  photos: ImageSource[];
  captions?: string[];
  onChange: (index: number, value: string) => void;
}) {
  // Das kleine Foto ist so hoch wie das Feld daneben, in jeder Schriftgröße
  const [fieldHeight, setFieldHeight] = useState(0);
  if (photos.length < 2) return null;
  return (
    <View style={styles.captionList}>
      {photos.map((photo, i) => (
        <View key={i} style={styles.captionRow}>
          <View style={[styles.captionThumb, fieldHeight ? { width: fieldHeight, height: fieldHeight } : null]}>
            <Image source={posterOf(photo)} style={StyleSheet.absoluteFill} contentFit="cover" />
          </View>
          <View style={styles.flexFill}>
            <TextField
              label={t('Bildunterschrift zu Foto {i} (optional)', { i: i + 1 })}
              value={captions?.[i] ?? ''}
              onChangeText={(value) => onChange(i, value)}
              onLayout={i ? undefined : (e) => setFieldHeight(Math.round(e.nativeEvent.layout.height))}
              maxLength={PHOTO_CAPTION_MAX}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Titel direkt auf dem Foto, wie später im Feed (Daria, 22.10.2026): Glasfläche unten im Bild.
 * Tippen ins Feld schreibt den Titel, Tippen aufs Bild daneben wählt das Foto.
 */
export type PhotoTitle = {
  value: string;
  onChange: (value: string) => void;
  error?: string;
  nudge?: Nudge;
  maxLength?: number;
  /** Nur Bild: Titel ist freiwillig (Daria, 06.11.2026) */
  optional?: boolean;
};

/** Blur im Browser: unscharf wird nur, was hinter dem Element liegt (Daria, 30.10.2026) */
const webBlur = Platform.OS === 'web' ? ({ backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' } as object) : {};

/** Eine Zeile Titel (`text.cardTitle`) */
const TITLE_LINE = text.cardTitle.lineHeight;

export function PhotoPicker({
  photo,
  hint,
  error,
  onChange,
  title,
  overlay,
  onSticker,
  video,
}: PhotoPickerProps & {
  /** Auch ein Video anbieten (Videos in Posts, Maria Arkadieff, 2026-12-22) */
  video?: boolean;
  title?: PhotoTitle;
  /** Ebene über dem Foto, z. B. Text direkt auf dem Foto (`PhotoTextOnPhoto`). Fängt Tippen aufs Foto ab. */
  overlay?: ReactNode;
  /** Eigene Sticker: runder Knopf links neben der Kamera, öffnet die Kollektionen (Maria Arkadieff, 2026-12-10) */
  onSticker?: () => void;
}) {
  const tone = useSpaceText();
  // Ausschnitt über „Ausschnitt ändern“ im Menü des Fotos, im Format einer Feed-Karte (Daria, 01.12.2026)
  const crop = usePhotoCrop(onChange, POST_PHOTO_ASPECT);
  // Ein Video wird nicht zugeschnitten, sein Standbild folgt dem Video
  const choose = () =>
    choosePhoto(crop.picked, {
      title: photo ? (videoOf(photo) ? t('Video ändern') : t('Foto ändern')) : undefined,
      extra: videoOf(photo) ? undefined : crop.cropOption(photo),
      video,
    });
  const [focused, setFocused] = useState(false);
  // Höhe des Titels folgt dem Text (Daria, 30.10.2026); im Browser wäre das Feld sonst zwei Zeilen hoch
  const [titleHeight, setTitleHeight] = useState<number>(TITLE_LINE);
  const ownRef = useRef<View>(null);
  const titleRef = title?.nudge?.ref ?? ownRef;
  // „Fertig“ oder Enter im Titel springt ins nächste Feld (Nudge.tsx)
  const titleInputRef = useRef<TextInput>(null);
  const goNext = useNextField(titleInputRef, titleRef);
  const hinted = !title?.error && !!title?.nudge?.hint;
  const titleHelper = title?.error ?? title?.nudge?.hint;
  // Ohne Rahmen (Daria, 24.10.2026); ein Fehler zeigt einen roten Rand, das aktive Feld einen lila (Daria, 2026-11-09)
  const accent = useFocusColor();
  const titleBorder = title?.error || hinted ? color.accent.error : focused ? accent : 'transparent';
  // Leere Fläche: Solange der Finger drauf ist, lila Rahmen wie ein aktives Feld (Daria, 2026-11-09)
  const [pressing, setPressing] = useState(false);
  // Browser: Ein Bild auf die Fläche ziehen wählt es wie die Mediathek, auch über einem schon gewählten Foto (ImageDrop.tsx).
  // Darüber zeigt die leere Fläche denselben Rand wie beim Drücken, das Foto einen Rand gleicher Art.
  const drop = useImageDrop((dropped) => crop.picked(dropped[0]));
  const active = pressing || drop.dragging;
  const emptyText = (
    <>
      <Icon name="camera" />
      <Text style={[text.body, { color: color.text.primary }]}>{video ? t('Foto oder Video hinzufügen') : t('Foto aufnehmen oder auswählen')}</Text>
      <Text style={[text.caption, { color: error ? color.accent.error : color.text.secondary }]}>{hint}</Text>
    </>
  );

  return (
    <View style={styles.field}>
      {/* Das Titelfeld liegt neben der Fläche und nicht in ihr. Auf Android reicht ein Tippen ins Feld
          sonst an die Fläche weiter, und die Bildauswahl geht auf (Daria, 25.10.2026). */}
      <View
        ref={drop.dropRef}
        style={[
          styles.photoPicker,
          !photo && styles.photoPickerEmpty,
          !photo ? { borderColor: tone.secondary } : null,
          !photo && error ? styles.photoPickerError : null,
          title ? styles.photoPickerTitled : null,
          title && !photo ? styles.photoPickerTitledEmpty : null,
          !photo && error && title ? styles.photoPickerTitledEmptyPressed : null,
          !photo && active ? [styles.photoPickerPressed, { borderColor: accent }] : null,
          !photo && active && title ? styles.photoPickerTitledEmptyPressed : null,
        ]}
      >
        {/* Mit Foto und Titel: Tippen aufs Foto schreibt den Titel, das Foto ändert der Knopf oben rechts (Daria, 30.10.2026) */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={photo && title ? t('Titel eingeben') : photo ? (videoOf(photo) ? t('Video ändern') : t('Foto ändern')) : video ? t('Foto oder Video hinzufügen') : t('Foto aufnehmen oder auswählen')}
          accessibilityHint={photo && title ? undefined : hint}
          onPress={photo && title ? () => titleInputRef.current?.focus() : choose}
          onPressIn={() => setPressing(true)}
          onPressOut={() => setPressing(false)}
          style={StyleSheet.absoluteFill}
        >
          {photo ? <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          {videoOf(photo) ? <PlayBadge size={56} /> : null}
          {!photo && !title ? <View style={styles.photoEmptyText}>{emptyText}</View> : null}
        </Pressable>
        {photo && overlay ? overlay : null}
        {/* Mit Titel liegt der Hinweis im Fluss über dem Titel, damit die Fläche nur so hoch ist wie nötig
            (Daria, 27.10.2026). Tippen geht durch ihn hindurch an die Fläche. */}
        {!photo && title ? <View style={styles.photoEmptyTextTitled}>{emptyText}</View> : null}
        {photo && title ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Foto ändern')}
            onPress={choose}
            style={({ pressed }) => [styles.photoChange, pressed && styles.photoChangePressed]}
          >
            {Platform.OS === 'web' ? null : <BlurView intensity={30} tint={appLook.scheme} style={StyleSheet.absoluteFill} />}
            <View style={styles.overBlur}>
              <Icon name="camera" size={18} />
            </View>
          </Pressable>
        ) : null}
        {photo && onSticker ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Sticker aufkleben')}
            onPress={onSticker}
            style={({ pressed }) => [styles.photoChange, title ? styles.photoSticker : null, pressed && styles.photoChangePressed]}
          >
            {Platform.OS === 'web' ? null : <BlurView intensity={30} tint={appLook.scheme} style={StyleSheet.absoluteFill} />}
            <View style={styles.overBlur}>
              <Icon name="sticker" size={18} />
            </View>
          </Pressable>
        ) : null}
        {title ? (
          <Pressable
            ref={titleRef}
            accessible={false}
            onPress={() => titleInputRef.current?.focus()}
            style={(state) => {
              // Ruhig: heller und mit Blur; Tippen, Fahren mit der Maus oder Schreiben: dunkler (Daria, 30.10.2026)
              const active = focused || state.pressed || (state as { hovered?: boolean }).hovered;
              return [
                styles.photoTitle,
                photo ? styles.photoTitleOnPhoto : null,
                photo && active ? styles.photoTitleActive : null,
                focused || hinted ? styles.photoTitleFocused : null,
                { borderColor: titleBorder },
              ];
            }}
          >
            {/* Blur macht nur das Foto dahinter unscharf: im Browser per backdrop-filter am Feld selbst, sonst BlurView darunter */}
            {photo && Platform.OS !== 'web' ? <BlurView intensity={30} tint={appLook.scheme} style={StyleSheet.absoluteFill} /> : null}
            <TextInput
              ref={titleInputRef}
              value={title.value}
              onChangeText={(v) => {
                title.nudge?.clear();
                title.onChange(v);
              }}
              maxLength={title.maxLength ?? 60}
              placeholder={title.optional ? t('Titel (optional)') : t('Titel eingeben')}
              placeholderTextColor={color.text.placeholder}
              selectionColor={accent}
              accessibilityLabel={title.optional ? t('Titel (optional)') : t('{label}, Pflichtfeld', { label: t('Titel') })}
              accessibilityHint={titleHelper}
              multiline
              scrollEnabled={false}
              // Mehrzeilig nur zum Umbrechen: Enter schreibt keinen Zeilenumbruch, sondern geht weiter.
              // Der Browser kennt nur `blurOnSubmit` (react-native-web).
              submitBehavior={goNext ? 'submit' : 'blurAndSubmit'}
              {...(Platform.OS === 'web' ? ({ blurOnSubmit: true } as object) : null)}
              returnKeyType={goNext ? 'next' : 'done'}
              onSubmitEditing={() => goNext?.()}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onContentSizeChange={(e) => setTitleHeight(Math.max(TITLE_LINE, Math.ceil(e.nativeEvent.contentSize.height)))}
              {...(Platform.OS === 'web' ? ({ rows: 1 } as object) : null)}
              style={[styles.photoTitleInput, styles.overBlur, { height: titleHeight }]}
            />
          </Pressable>
        ) : null}
        {photo && drop.dragging ? <DropRing radius={radius.md} /> : null}
      </View>
      {titleHelper ? <Text style={[styles.helper, title?.error ? styles.helperError : nudgeStyles.hint]}>{titleHelper}</Text> : null}
      {crop.cropper}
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
  switchDisabled: { opacity: 0.45 },
  handTrack: { width: HAND_W, height: HAND_H },
  handKnob: { position: 'absolute', left: 0, top: (HAND_H - HAND_KH) / 2 },
  flex: { flex: 1 },
  link: { textDecorationLine: 'underline', color: color.text.primary },
  // Label nah am Feld (Daria, 2026-11-23: Abstand zentral leicht verringern)
  field: { gap: space[2] },
  fieldLabel: { ...text.caption, color: color.text.secondary },
  // Neben der Beschriftung, ohne die Zeile zu verschieben
  saveMark: { position: 'absolute', top: 0, right: 0 },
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
  // Platz rechts für „Anzeigen“ / „Verbergen“; der Knopf ist so hoch wie das Feld und mindestens 44 breit
  inputReveal: { paddingRight: space[12] + 88 },
  // Platz rechts für ein Zeichen im Feld (`end`), z. B. den Griff mit 40 Tippfläche
  inputEnd: { paddingRight: space[12] + 40 },
  end: { position: 'absolute', right: space[12], top: 0, bottom: 0, justifyContent: 'center' },
  reveal: { position: 'absolute', right: 0, top: 0, bottom: 0, minWidth: 44, paddingHorizontal: space[12], justifyContent: 'center', alignItems: 'flex-end' },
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
  extraRow: { flexDirection: 'row', gap: space[8] },
  captionList: { gap: space[16] },
  // Foto unten bündig mit dem Feld, die Beschriftung steht darüber
  captionRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space[12] },
  captionThumb: { width: 48, height: 48, borderRadius: radius.md, overflow: 'hidden' },
  flexFill: { flex: 1 },
  extraTile: { width: 88, height: 88, borderRadius: radius.md, overflow: 'hidden' },
  extraAdd: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: fields.line,
    borderStyle: 'dashed',
    borderColor: fields.inkLine ? color.text.primary : color.text.secondary,
  },
  extraRemove: {
    position: 'absolute',
    top: space[4],
    right: space[4],
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(31,33,35,0.75)',
  },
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
  photoPicker: {
    height: 240,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[8],
    overflow: 'hidden',
  },
  photoPickerEmpty: { borderWidth: fields.line, borderStyle: 'dashed', borderColor: fields.inkLine ? color.text.primary : color.text.secondary },
  // Fehler: durchgezogener, kräftiger Rand wie beim aktiven Feld, nur in der Fehlerfarbe (Daria, 2026-11-12)
  photoPickerError: { borderWidth: stroke.focus, borderStyle: 'solid', borderColor: color.accent.error },
  // Gedrückt: durchgezogener, kräftiger lila Rand; das Innere rückt um die Differenz ein, damit nichts springt
  photoPickerPressed: { borderWidth: stroke.focus, borderStyle: 'solid', borderColor: color.accent.focus },
  photoPickerTitledEmptyPressed: {
    padding: space[12] - (stroke.focus - fields.line),
    paddingTop: space[24] - (stroke.focus - fields.line),
  },
  photoPickerTitled: { height: 300, justifyContent: 'flex-end', alignItems: 'stretch', padding: space[12] },
  photoEmptyText: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 72, alignItems: 'center', justifyContent: 'center', gap: space[8] },
  // Leere Fläche mit Titel: so hoch wie der Inhalt. Oben wenig Luft, zum Titel etwas weniger als vorher (Daria, 27.10.2026)
  photoPickerTitledEmpty: { height: 'auto', justifyContent: 'flex-start', paddingTop: space[24], gap: space[48] },
  photoEmptyTextTitled: { alignItems: 'center', gap: space[8], pointerEvents: 'none' },
  photoTitle: {
    paddingVertical: space[12],
    paddingHorizontal: space[16],
    borderRadius: radius.md,
    backgroundColor: color.bg.glass,
    borderWidth: stroke.ultraThin,
    overflow: 'hidden',
  },
  // Auf dem Foto: weniger dunkel, dafür Blur (Daria, 30.10.2026)
  photoTitleOnPhoto: { backgroundColor: color.bg.sheet, ...webBlur },
  photoTitleActive: { backgroundColor: color.bg.glass },
  // Aktives Feld mit kräftigerem lila Rand; das Innere rückt um die Differenz ein, damit nichts springt
  photoTitleFocused: {
    borderWidth: stroke.focus,
    paddingVertical: space[12] - (stroke.focus - stroke.ultraThin),
    paddingHorizontal: space[16] - (stroke.focus - stroke.ultraThin),
  },
  // Foto ändern: runder Knopf oben rechts, wenn Tippen aufs Foto den Titel öffnet
  photoChange: {
    position: 'absolute',
    top: space[12],
    right: space[12],
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.bg.sheet,
    ...webBlur,
  },
  photoChangePressed: { backgroundColor: color.bg.glass },
  // Sticker links neben der Kamera, 8 Luft wie zwischen Knöpfen einer Reihe
  photoSticker: { right: space[12] + 40 + space[8] },
  // Über dem Blur: absolut liegende Flächen malen sonst über den Inhalt
  overBlur: { position: 'relative', zIndex: 1 },
  photoTitleInput: { ...text.cardTitle, color: color.text.primary, padding: 0, textAlign: 'center', outlineStyle: 'none', overflow: 'hidden' } as never,
}));

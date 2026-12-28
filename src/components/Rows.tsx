import { cloneElement, isValidElement, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Text } from './T';
import { FieldSuggestions } from './FieldSuggestions';

import type { User } from '../data/types';
import { useFocusColor } from '@kiezcoins/ui/theme/signal';
import { themed, color, page, size, space, stroke, text, font } from '@kiezcoins/ui/theme/tokens';
import { Avatar } from './AuthorRow';
import { HoverFill } from './HoverFill';
import { Icon } from './icons/Icon';
import { IconButton } from './IconButton';
import { t } from '../data/texts';
import { appLook } from '@kiezcoins/ui/theme/look';
import { markHits } from '../data/accountSearch';
import { SaveMark, useSaveMarks } from './SaveMark';

/** So lange darf ein Vorschlag nach dem Fokusverlust noch sein Antippen melden, ehe die Zeile speichert und zugeht */
const BLUR_GRACE_MS = 150;

type EditableRowProps = {
  label: string;
  value: string;
  /**
   * Speichert beim Häkchen oder beim Verlassen des Felds. Gibt es ein Versprechen zurück, steht danach „Gespeichert ✓“
   * neben der Beschriftung (Live speichern, Maria Arkadieff, 2026-12-21); `false` heißt: nicht gespeichert.
   */
  onSave: (value: string) => void | Promise<unknown>;
  /** Statt eines Textfelds eigenen Inhalt zum Bearbeiten zeigen (z. B. Auswahl der Ansprache) */
  renderEditor?: (draft: string, setDraft: (value: string) => void) => React.ReactNode;
  maxLength?: number;
  /** Leeren erlaubt (z. B. Bio). Ohne Wert steht `placeholder` grau da. */
  allowEmpty?: boolean;
  placeholder?: string;
  /** Mehrzeilig eingeben (Bio) */
  multiline?: boolean;
  keyboardType?: 'default' | 'url';
  /**
   * Vorschläge, die im leeren Feld schweben (Deckname, Daria 20.12.2026). Antippen trägt den Namen ein, der Cursor
   * bleibt am Ende im Feld. Die Eingabe ist dann so hoch wie ein Chip, auch nach der Wahl, damit nichts springt.
   */
  suggestions?: string[];
  /** Beim Öffnen mit leerem Feld beginnen, z. B. solange der Deckname noch der vergebene „Stranger-…“ ist */
  startEmpty?: boolean;
};

/**
 * Figma „EditableRow“ (Display, Editing): Kachel, die beim Antippen zum Eingabefeld wird.
 * Häkchen speichert, Verlassen ohne Speichern verwirft.
 */
export function EditableRow({ label, value, onSave, renderEditor, maxLength, allowEmpty, placeholder, multiline, keyboardType, suggestions, startEmpty }: EditableRowProps) {
  const [editing, setEditing] = useState(false);
  const saves = useSaveMarks();
  const focusColor = useFocusColor();
  const [draft, setDraft] = useState(value);
  // Speichern genau einmal: beim Häkchen oder beim Verlassen des Felds. Das Feld verliert den Fokus,
  // bevor das Häkchen den Tipp bekommt, deshalb speichert schon onBlur.
  const committed = useRef(false);
  const inputRef = useRef<TextInput>(null);
  // Tippen auf einen Vorschlag nimmt dem Feld kurz den Fokus; das ist kein Verlassen und speichert nicht
  const picking = useRef(false);
  const offer = !!suggestions?.length && !renderEditor && !multiline;
  const floating = offer && !draft;
  const commit = () => {
    if (committed.current) return;
    committed.current = true;
    const next = draft.trim();
    if ((next || allowEmpty) && next !== value) {
      const saving = onSave(next);
      if (saving) saves.track('value', saving);
    }
    setEditing(false);
  };

  const input = (
    <TextInput
      ref={inputRef}
      style={[styles.value, styles.input, offer && styles.inputTall]}
      value={draft}
      onChangeText={setDraft}
      onFocus={() => {
        picking.current = false;
      }}
      onBlur={() => {
        if (!offer) return commit();
        // Im Browser meldet der Vorschlag sein Antippen erst nach dem Fokusverlust; kurz warten, ob einer gewählt wird
        setTimeout(() => {
          if (!picking.current) commit();
        }, BLUR_GRACE_MS);
      }}
      onSubmitEditing={commit}
      returnKeyType="done"
      autoFocus
      maxLength={maxLength}
      multiline={multiline}
      submitBehavior={multiline ? 'blurAndSubmit' : undefined}
      keyboardType={keyboardType === 'url' ? 'url' : 'default'}
      autoCapitalize={keyboardType === 'url' ? 'none' : undefined}
      autoCorrect={keyboardType === 'url' ? false : undefined}
      placeholder={floating ? undefined : placeholder}
      // Solange die Vorschläge im Feld schweben, stünde der Cursor unter dem ersten
      caretHidden={floating}
      placeholderTextColor={color.text.placeholder}
      accessibilityLabel={label}
      selectionColor={focusColor}
    />
  );

  if (!editing) {
    return (
      <Pressable
        style={styles.row}
        accessibilityRole="button"
        accessibilityLabel={t('{label}: {value}. Ändern', { label, value })}
        onPress={() => {
          setDraft(startEmpty ? '' : value);
          committed.current = false;
          setEditing(true);
        }}
      >
        <View style={styles.texts}>
          <Text style={styles.label}>{label}</Text>
          {saves.mark('value') ? (
            <View style={styles.saveMark} pointerEvents="none">
              <SaveMark state={saves.mark('value')} />
            </View>
          ) : null}
          <Text style={[styles.value, !value && placeholder ? { color: color.text.secondary } : null]}>{value || placeholder}</Text>
        </View>
      </Pressable>
    );
  }

  return (
    <View style={[styles.row, styles.editing, { borderColor: focusColor }]}> 
      <View style={styles.texts}>
        <Text style={styles.label}>{label}</Text>
        {renderEditor ? (
          renderEditor(draft, setDraft)
        ) : offer ? (
          <View style={styles.offerWrap}>
            {input}
            <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
              <FieldSuggestions
                flush
                names={suggestions ?? []}
                empty={!draft}
                onPressIn={() => {
                  picking.current = true;
                }}
                onPick={(name) => {
                  setDraft(name);
                  requestAnimationFrame(() => {
                    inputRef.current?.focus();
                    inputRef.current?.setSelection?.(name.length, name.length);
                  });
                }}
              />
            </View>
          </View>
        ) : (
          input
        )}
      </View>
      {(
        <IconButton
          icon="check"
          accessibilityLabel={t('{label} speichern', { label })}
          onPress={commit}
        />
      )}
    </View>
  );
}

type NavRowProps = {
  label: string;
  value?: string;
  tone?: 'default' | 'danger';
  /** `external`: die Zeile öffnet eine Seite außerhalb der App */
  iconEnd?: 'chevron-right' | 'external';
  /** Ausgegraut, bleibt tippbar: `onPress` erklärt dann, warum es gerade nicht geht */
  muted?: boolean;
  /** Icon oder Avatar vor dem Namen, in der Breite der Gruppenzeilen (Daria, 2026-11-30: „auch hier dürfen Icons hin“) */
  leading?: ReactNode;
  /** Zweite Zeile unter dem Namen in der Schrift der Unterzeilen, z. B. die Fundstelle der Suche in „Dein Konto“ */
  note?: string;
  /** Wörter der Suche (`searchWords`): Sie stehen in der Unterzeile fett (Maria Arkadieff, 28.12.2026) */
  marks?: string[];
  onPress: () => void;
};

/**
 * Text mit den Treffern der Suche in fett (Maria Arkadieff, 28.12.2026: „Geht es Worte fett zu machen?“). Fett heißt
 * das Gewicht, mit dem der Look sonst hervorhebt: SemiBold, in Klartext Medium wie an jeder Hervorhebung dort. Die Farbe
 * bleibt die der Zeile, so springt nichts aus der Reihe.
 */
/** Nur mit Wörtern einsetzen: ohne sie den Text selbst, damit `T` ihn übersetzt */
export function Marked({ text: value, marks }: { text: string; marks: string[] }) {
  // Die Zeile übersetzt ihren Text sonst selbst (`T`); in Stücke geteilt geht das nicht mehr, also vorher
  return (
    <>
      {markHits(t(value), marks).map((part, i) =>
        part.hit ? (
          <Text key={i} style={styles.mark} translated>
            {part.text}
          </Text>
        ) : (
          part.text
        ),
      )}
    </>
  );
}

/** Liste von `NavRow`s: Zeilen ohne Kasten, jede schließt mit einer feinen Linie (`color.line.row`, Daria, 2026-11-28) */
export function NavList({ children }: { children: ReactNode }) {
  return <View>{children}</View>;
}

/** Figma „NavRow“ (Default, Danger): Zeile, die zu einem anderen Screen führt. */
export function NavRow({ label, value, tone = 'default', iconEnd = 'chevron-right', muted, leading, note, marks, onPress }: NavRowProps) {
  return (
    <Pressable
      style={({ pressed }) => [styles.row, styles.navRow, muted && styles.muted, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={[label, value, note].filter(Boolean).join(', ')}
      onPress={onPress}
    >
      {({ hovered }: { pressed: boolean; hovered?: boolean }) => (
      <>
      <HoverFill on={hovered} />
      {leading ? <View style={styles.groupLeading}>{leading}</View> : null}
      {note ? (
        <View style={styles.texts}>
          <Text style={[styles.value, tone === 'danger' && { color: color.accent.signal }]}>{label}</Text>
          <Text style={styles.navDescription} numberOfLines={1}>
            {marks?.length ? <Marked text={note} marks={marks} /> : note}
          </Text>
        </View>
      ) : (
        <Text style={[styles.value, styles.flex, tone === 'danger' && { color: color.accent.signal }]}>{label}</Text>
      )}
      {value ? <Text style={styles.label}>{value}</Text> : null}
      <Icon name={iconEnd} size={size.icon} color={color.icon.trail ?? color.text.secondary} />
      </>
      )}
    </Pressable>
  );
}

type ProfileHeaderProps = {
  user: User;
  name: string;
  details: string[];
  onPress: () => void;
};

/**
 * Kopfbereich der Kontoseite ohne Karte (Daria, 2026-11-17, Entwurf A, „etwas größer“): großes Profilbild, Deckname,
 * persönliche Angaben in einer Zeile. Führt zum Bearbeiten; die Zeile „Dieses Profil bearbeiten“ steht darunter (21.12.2026).
 */
export function ProfileHeader({ user, name, details, onPress }: ProfileHeaderProps) {
  return (
    <Pressable
      style={({ pressed }) => [styles.profileHeader, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={t('Persönliche Angaben: {name}, {details}. Ändern', { name, details: details.join(', ') })}
      onPress={onPress}
    >
      <Avatar user={{ ...user, name }} diameter={PROFILE_AVATAR} ringColor={color.bg.screen} />
      <View style={styles.headerTexts}>
        <Text style={styles.headerName} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.headerDetails} numberOfLines={1}>
          {details.join(' · ')}
        </Text>
        {/* „Profil bearbeiten“ steht seit 21.12.2026 als eigene Zeile unter dem Kopf (Kontoseite, Maria) */}
      </View>
    </Pressable>
  );
}

const PROFILE_AVATAR = 80;

/** Gruppe von `NavGroupRow`s auf der Kontoseite: Zeilen ohne Kasten, jede schließt mit einer feinen Linie */
export function NavGroup({ children }: { children: ReactNode }) {
  return <View>{children}</View>;
}

/**
 * Zeile der Kontoseite: Icon ohne Kreis, Titel und eine Zeile Beschreibung, Pfeil. `background` ist die Farbe des
 * Bereichs (`color.accountCards.*`, Daria, 2026-11-17). Sie färbt das Icon, die Zeile selbst steht ohne Fläche.
 */
export function NavGroupRow({
  title,
  description,
  marks,
  leading,
  background,
  onPress,
}: {
  title: string;
  description?: string;
  /** Wörter der Suche, fett in der Beschreibung, wie bei `NavRow` */
  marks?: string[];
  leading: ReactNode;
  background: string;
  onPress: () => void;
}) {
  const tinted = background !== 'transparent';
  return (
    <Pressable
      style={({ pressed }) => [styles.groupRow, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={description ? `${title}, ${description}` : title}
      onPress={onPress}
    >
      {({ hovered }: { pressed: boolean; hovered?: boolean }) => (
      <>
      <HoverFill on={hovered} />
      {/* Das Icon trägt die Farbe des Bereichs. Looks ohne Bereichsfarben (`transparent`) lassen dem Icon seine Tinte. */}
      <View style={styles.groupLeading}>{tinted && isValidElement(leading) ? cloneElement(leading as ReactElement<{ color?: string; fill?: string }>, { color: background, fill: background }) : leading}</View>
      <View style={styles.texts}>
        <Text style={styles.navTitle} numberOfLines={1}>
          {title}
        </Text>
        {description ? (
          <Text style={styles.navDescription} numberOfLines={1}>
            {marks?.length ? <Marked text={description} marks={marks} /> : description}
          </Text>
        ) : null}
      </View>
      <Icon name="chevron-right" size={size.icon} color={color.icon.trail ?? color.text.secondary} />
      </>
      )}
    </Pressable>
  );
}

const styles = themed(() => StyleSheet.create({
  saveText: { ...text.bodyStrong, color: color.accent.primary },
  // Zeile ohne Kasten: steht auf der Linie der Überschrift und schließt mit einer feinen Linie (Daria, 2026-11-28)
  // Abstand zwischen Icon, Text und Pfeil 16 statt 12 (Maria, 21.12.2026: „etwas mehr space? (überall)“)
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[16],
    paddingVertical: space[12],
    minHeight: 60,
    borderBottomWidth: 1,
    borderBottomColor: color.line.row,
    // Ebene für HoverFill
    zIndex: 0,
  },
  navRow: { minHeight: size.control },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: space[16], paddingVertical: space[12], minHeight: page.row.minHeight, borderBottomWidth: 1, borderBottomColor: color.line.row, zIndex: 0 },
  // Ohne overflow: hidden, damit kein Icon gekappt wird (Regel „Icons nie abschneiden“, Daria, 2026-11-29)
  groupLeading: { width: page.row.leadingWidth, minHeight: 40, alignItems: page.row.leadingAlign, justifyContent: 'center' },
  navTitle: { ...text.listItemTitle, color: color.text.primary },
  // 14 pt statt 12, einzeilig (Daria, 2026-11-17)
  navDescription: { ...text.bodySm, color: color.text.secondary },
  mark: { fontFamily: appLook.isKlartext ? font.medium : font.semiBold },
  // Aktives Feld mit kräftigerem lila Rand wie alle Eingabefelder (stroke.focus, Daria, 2026-11-09); Abstände um die Differenz kleiner
  editing: {
    borderWidth: stroke.focus,
    paddingVertical: space[4] - (stroke.focus - stroke.thin),
    paddingRight: space[4] - (stroke.focus - stroke.thin),
    paddingLeft: space[12] - (stroke.focus - stroke.thin),
  },
  // Kopfbereich direkt auf dem Grund, ohne Karte (Daria, 2026-11-17)
  profileHeader: { flexDirection: 'row', alignItems: 'center', gap: space[16], paddingVertical: space[8] },
  headerTexts: { flex: 1, gap: space[4] },
  headerName: { ...text.profileName, color: color.icon.large },
  headerDetails: { ...text.bodySm, color: color.text.secondary },
  pressed: { opacity: 0.8 },
  muted: { opacity: 0.45 },
  texts: { flex: 1, gap: space[2] },
  flex: { flex: 1 },
  label: { ...text.caption, color: color.text.secondary },
  // Neben der Beschriftung, ohne die Zeile zu verschieben
  saveMark: { position: 'absolute', top: 0, right: 0 },
  value: { ...text.body, color: color.text.primary },
  input: { padding: 0 },
  // So hoch wie ein Vorschlag (FieldSuggestions), Text mittig: Er steht dort, wo die Schrift des Chips stand
  inputTall: { height: 36 },
  // Unter den Chips so viel Luft wie über der Bezeichnung, sonst stoßen sie an den Rand der Zeile
  offerWrap: { marginBottom: space[8] },
}));

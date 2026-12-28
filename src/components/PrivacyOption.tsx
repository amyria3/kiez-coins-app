import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { themed, color, font, space, text } from '@kiezcoins/ui/theme/tokens';
import { SwitchRow } from '@kiezcoins/ui/components/Form';
import { Text } from '@kiezcoins/ui/components/T';
import { Button } from '@kiezcoins/ui/components/Button';
import { CONSEQUENCES_TITLE, publishConsequences, searchWarning, WARNING_BUTTONS, WARNING_TITLE, type PrivateField } from '../data/privacy';

/**
 * Ein Schalter einer Privacy-Option. `warning` gilt der Stellung `warnAt`: Wer den Schalter dorthin legt, sieht die
 * Folgen in Rot und bestätigt mit „Trotzdem öffentlich“, bevor `onChange` kommt. Gewarnt wird immer dann, wenn die
 * gewählte Stellung eine Angabe für eine unbestimmte Zahl Menschen sichtbar macht, egal ob das an oder aus ist.
 */
export type PrivacySwitch = {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  /** Nur zeigen, solange es gilt, z. B. „Sichtbar für Mitglieder der Gruppe ‹Name›“ nur bei ausgeblendeter Angabe */
  shown?: boolean;
  warnAt?: boolean;
  /** `action`: Textlink hinter der letzten Folge, z. B. „ausschalten“ für die Suchmaschinen-Einstellung */
  warning?: { lead: string; lines: string[]; action?: { label: string; onPress: () => void } };
};

/**
 * EINE Komponente für alle Privacy-Optionen (Daria, 07.12.2026). Vier Zustände, immer gleich aufgebaut:
 * 1. Nur Text: keine Schalter (`switches` leer), etwa offline oder ohne Digitale Visitenkarte.
 * 2. Text plus „ändern“ (offen an derselben Stelle „So lassen“, klappt wieder ein): Ruhezustand, sobald es etwas zu wählen gibt („ändern“ als unterstrichener Textlink, Daria,
 *    01.12.2026).
 * 3. Text plus Schalter: nach „ändern“, einem Tipp auf den Text oder dem Fokus aufs Feld (`reveal`). Bleibt offen,
 *    auch wenn das Feld den Fokus verliert, sonst verschwände er unter dem Finger.
 * 4. Text, Schalter und Warnung: Der Schalter steht schon auf der gewählten Seite, der Text nennt die gewählte
 *    Sichtbarkeit, darunter die Folgen in Rot mit „Ausblenden“ (vorn, sichere Wahl) und „Trotzdem öffentlich“.
 * Aufbau: erst der Hinweis zum Feld (`note`), dann die Sichtbarkeit als letzter Abschnitt; offen bekommt der Block Luft
 * nach unten, damit er sichtbar zum Feld darüber gehört (Daria, 07.12.2026). Mehrere Schalter stehen unter einem Text,
 * statt die Sichtbarkeit zweimal zu nennen. Wortlaut kommt nur aus data/privacy.ts, `text` bekommt die angezeigten
 * Stellungen und nennt danach die Sichtbarkeit.
 */
export function PrivacyOption({
  text: label,
  note,
  switches = [],
  reveal,
}: {
  text: string | ((values: boolean[]) => string);
  note?: string;
  switches?: PrivacySwitch[];
  reveal?: boolean;
}) {
  const [open, setOpen] = useState(false);
  // Schalter, dessen Warnung offen ist, und die Stellung, die bestätigt werden soll
  const [pending, setPending] = useState<{ i: number; value: boolean } | null>(null);
  // Stand beim Aufklappen: „So lassen“ stellt ihn wieder her
  const [initial, setInitial] = useState<boolean[] | null>(null);
  const currentValues = switches.map((s) => s.value).join();
  useEffect(() => {
    if (reveal) setOpen(true);
  }, [reveal]);
  useEffect(() => {
    if (open && !initial) setInitial(currentValues.split(',').map((v) => v === 'true'));
    if (!open && initial) setInitial(null);
  }, [open, initial, currentValues]);
  const choosable = switches.length > 0;
  const values = switches.map((s, i) => (pending?.i === i ? pending.value : s.value));
  const shown = typeof label === 'function' ? label(values) : label;
  const openIt = choosable && !open ? () => setOpen(true) : undefined;
  return (
    <View style={[styles.wrap, open && styles.wrapOpen]}>
      {note ? <Text style={styles.hint}>{note}</Text> : null}
      <Text style={styles.hint} onPress={openIt} suppressHighlighting>
        {shown}
        {openIt ? (
          <>
            {' '}
            <Text
              style={styles.change}
              accessibilityRole="button"
              accessibilityLabel={t('Ändern, wer die Angabe sieht')}
              onPress={openIt}
              suppressHighlighting
            >
              {t('ändern')}
            </Text>
          </>
        ) : null}
        {/* Offen steht an derselben Stelle „So lassen“: klappt die Schalter wieder ein, verwirft eine offene
            Warnung und stellt die Schalter auf den Stand beim Aufklappen zurück (Daria, 07.12.2026) */}
        {choosable && open ? (
          <>
            {/* „….Visitenkarte. So lassen.“, nur „So lassen“ unterstrichen (Daria, 07.12.2026) */}
            {'. '}
            <Text
              style={styles.change}
              accessibilityRole="button"
              onPress={() => {
                setPending(null);
                switches.forEach((sw, i) => {
                  if (initial && initial[i] !== undefined && sw.value !== initial[i]) sw.onChange(initial[i]);
                });
                setOpen(false);
              }}
              suppressHighlighting
            >
              {t('So lassen')}
            </Text>
            {'.'}
          </>
        ) : null}
      </Text>
      {open
        ? switches.map((s, i) =>
            s.shown === false || (pending && pending.i !== i) ? null : (
              <View key={s.label} style={styles.confirm}>
                <SwitchRow
                  // Die Frage nennt, was ein Tipp tut (Daria, 07.12.2026, nur bei Privacy-Optionen)
                  label={`${t(s.label)}. ${t(values[i] ? 'Ausschalten?' : 'Einschalten?')}`}
                  value={values[i]}
                  onValueChange={(v) => {
                    if (s.warning && v === (s.warnAt ?? true)) setPending({ i, value: v });
                    else {
                      setPending(null);
                      s.onChange(v);
                    }
                  }}
                />
                {pending?.i === i && s.warning ? (
                  <>
                    <Consequences lead={s.warning.lead} lines={s.warning.lines} action={s.warning.action} />
                    <Button label={WARNING_BUTTONS.hide} onPress={() => setPending(null)} />
                    <Button
                      label={WARNING_BUTTONS.publish}
                      variant="secondary"
                      onPress={() => {
                        setPending(null);
                        s.onChange(pending.value);
                      }}
                    />
                  </>
                ) : null}
              </View>
            ),
          )
        : null}
    </View>
  );
}

/** Warnung für Adresse, E-Mail oder Telefonnummer aus data/privacy.ts, für `PrivacySwitch.warning` */
export const publishWarning = (
  field: PrivateField | undefined,
  where: 'web' | 'card',
  slug?: string,
  search?: { on: boolean; turnOff: () => void },
) =>
  field
    ? {
        lead: searchWarning([field], where, t, slug),
        lines: publishConsequences([field], where, t, search?.on),
        // Steht die Einstellung an, lässt sie sich gleich hier ausschalten (Daria, 07.12.2026)
        action: search?.on ? { label: t('ausschalten'), onPress: search.turnOff } : undefined,
      }
    : undefined;

/**
 * Mögliche Folgen in Rot (Daria, 07.12.2026: „wenn ich den Schalter anmache und Daten im Web freischalte, müssen damit
 * auf Rot mögliche Konsequenzen angezeigt werden“). Steht an der Stelle der früheren Warnblase unter dem Schalter: Die
 * Blase kennt kein Rot, und zwei Warnungen übereinander sagten dasselbe zweimal. Fehlerrot (`color.accent.error`) wie
 * die Hinweise unter Feldern, Überschrift halbfett, je Folge eine Zeile mit Gedankenstrich und hängendem Einzug.
 */
function Consequences({ lead, lines, action }: { lead?: string; lines: string[]; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={styles.consequences} accessibilityRole="alert">
      {/* Wer es dann sieht, im Muster „Alle, die …, sehen …“ (searchWarning), vor den Folgen (Daria, 07.12.2026) */}
      {lead ? <Text style={[styles.consequence, styles.consequencesLead]}>{lead}</Text> : null}
      <Text style={[styles.consequence, styles.consequencesTitle]}>{t(CONSEQUENCES_TITLE)}</Text>
      {lines.map((l, i) => (
        <View key={l} style={styles.consequenceRow}>
          <Text style={styles.consequence} aria-hidden>
            –
          </Text>
          <Text style={[styles.consequence, styles.consequenceText]}>
            {l}
            {action && i === lines.length - 1 ? (
              <>
                {' '}
                <Text style={[styles.consequence, styles.consequenceLink]} accessibilityRole="button" onPress={action.onPress} suppressHighlighting>
                  {action.label}
                </Text>
              </>
            ) : null}
          </Text>
        </View>
      ))}
    </View>
  );
}

/**
 * Rückfrage beim Speichern (Daria, 03.12.2026: „robuste Warnungen, bevor Leute ihre private Adresse / Email /
 * Telefonnummer online stellen“). Der Hinweis am Feld warnt nur, wenn jemand den Schalter umlegt; wer eine neue Nummer
 * einträgt, die schon öffentlich steht, sähe sonst nichts. Deshalb fragt jedes Formular vor dem Speichern, sobald
 * `newlyPublic` (data/privacy.ts) etwas meldet. „Ausblenden“ speichert die genannten Angaben ausgeblendet und steht als sichere Wahl vorn (im Browser der gefüllte Knopf).
 */
export function askPublish(fields: PrivateField[], where: 'web' | 'card', slug?: string, searchListing?: boolean): Promise<'publish' | 'hide' | 'cancel'> {
  if (!fields.length) return Promise.resolve('publish');
  return new Promise((resolve) =>
    // Die Rückfrage des Systems kennt kein Rot: die Folgen als Liste unter dem Satz (Daria, 07.12.2026)
    Alert.alert(WARNING_TITLE, [searchWarning(fields, where, t, slug), '', ...publishConsequences(fields, where, t, searchListing).map((l) => `– ${l}`)].join('\n'), [
      { text: WARNING_BUTTONS.cancel, style: 'cancel', onPress: () => resolve('cancel') },
      { text: WARNING_BUTTONS.hide, onPress: () => resolve('hide') },
      { text: WARNING_BUTTONS.publish, onPress: () => resolve('publish') },
    ], { cancelable: true, onDismiss: () => resolve('cancel') }),
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { gap: space[6] },
  wrapOpen: { marginBottom: space[24] },
  confirm: { gap: space[12] },
  hint: { ...text.caption, color: color.text.secondary },
  change: { ...text.caption, color: color.text.secondary, textDecorationLine: 'underline' },
  consequences: { gap: space[6] },
  consequencesTitle: { fontFamily: font.semiBold },
  consequencesLead: { marginBottom: space[6] },
  consequence: { ...text.caption, color: color.accent.error },
  consequenceRow: { flexDirection: 'row', gap: space[6] },
  consequenceText: { flex: 1 },
  consequenceLink: { textDecorationLine: 'underline' },
}));

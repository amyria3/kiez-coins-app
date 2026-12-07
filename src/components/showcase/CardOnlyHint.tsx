import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { t } from '../../data/texts';
import { themed, color, font, space, text } from '../../theme/tokens';
import { SwitchRow } from '../Form';
import { Text } from '../T';
import { Button } from '../Button';
import { CONSEQUENCES_TITLE, publishConsequences, searchWarning, WARNING_BUTTONS, WARNING_TITLE, type PrivateField } from '../../data/privacy';

/**
 * Hinweis unter Adresse, E-Mail, Telefon und jedem Link im Formular des Schaufensters. Er nennt, wer die Angabe sieht,
 * dahinter steht „ändern“ als unterstrichener Textlink (Daria, 2026-12-01: „ändern als Inline Link, also underlines.
 * Clicke ich auf Telefon zum bearbeiten oder auf ‚ändern‘, öffnet eine Switch“). Ein Tipp auf den Hinweis, auf
 * „ändern“ oder ins Feld (`reveal`) öffnet darunter den Schalter „Für alle sichtbar, auch im Web“. Er bleibt offen,
 * auch wenn das Feld den Fokus verliert, sonst verschwände er beim Antippen unter dem Finger.
 *
 * Die zwei Stufen (Daria, 2026-12-01: „Optionen sind ‚Für alle sichtbar, auch im Web‘ und ‚Nur sichtbar für …‘. Die
 * Weitergabe der Visitenkarte ist ne andere Nummer“): an heißt `reach`, aus heißt `limitedReach` (Team und
 * Follower:innen). Gespeichert wird „aus“ als `cardOnly`.
 * `note` steht als eigener Absatz davor; die Sichtbarkeit ist immer der letzte Abschnitt (z. B. Adresse ohne Ort auf der Landkarte).
 */
export function CardOnlyHint({
  cardOnly,
  reach,
  limitedReach,
  note,
  publicField,
  where = 'web',
  reveal,
  hideLabel,
  extra,
  slug,
  onChange,
}: {
  cardOnly: boolean;
  reach: string;
  limitedReach: string;
  note?: string;
  /** Adresse, E-Mail oder Telefonnummer: vor der Freigabe ausdrücklich bestätigen, Satz aus data/privacy.ts */
  publicField?: PrivateField;
  /** Wo die Angabe öffentlich steht: Webseite des Schaufensters oder Visitenkarte */
  where?: 'web' | 'card';
  /** Das Feld darüber hat den Fokus: Schalter zeigen */
  reveal?: boolean;
  /**
   * Bei „Etwas exklusiver“ und „Konspirativ“: Schalter nach dem Kreis, der zuschaut (HIDE_SWITCH, Daria, 07.12.2026),
   * eingeschaltet heißt ausgeblendet. Nichts davon kommt ins Web, deshalb keine roten Folgen.
   */
  hideLabel?: string;
  /**
   * Zweiter Schalter unter einer ausgeblendeten Angabe (Digitale Visitenkarte mit Bezug: „Für Mitglieder der Gruppe
   * ‹Name› ausblenden“, Daria, 07.12.2026). Steht nur, solange die Angabe ausgeblendet ist.
   */
  extra?: { label: string; value: boolean; onChange: (on: boolean) => void };
  /** Kurzname des Schaufensters für „kiezcoins.de/s/{slug}“ in der Warnung */
  slug?: string;
  onChange: (cardOnly: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    if (reveal) setOpen(true);
  }, [reveal]);
  return (
    // Offen bekommt der Block Luft nach unten: Schalter und Warnung gehören sichtbar zum Feld darüber, nicht zum
    // nächsten (Daria, 07.12.2026: „zu welchem Input gehört der Schalter“)
    <View style={[styles.wrap, open && styles.wrapOpen]}>
      {/* Sichtbarkeit immer als letzter Abschnitt, Zusatz davor auf eigener Zeile (Daria, 07.12.2026) */}
      {note ? <Text style={styles.hint}>{note}</Text> : null}
      <Text style={styles.hint} onPress={open ? undefined : () => setOpen(true)} suppressHighlighting>
        {cardOnly && !confirming ? limitedReach : reach}
        {open ? null : (
          <>
            {' '}
            <Text
              style={styles.change}
              accessibilityRole="button"
              accessibilityLabel={t('Ändern, wer die Angabe sieht')}
              onPress={() => setOpen(true)}
              suppressHighlighting
            >
              {t('ändern')}
            </Text>
          </>
        )}
      </Text>
      {open && hideLabel ? <SwitchRow label={hideLabel} value={cardOnly} onValueChange={onChange} /> : null}
      {open && !hideLabel ? (
        <>
          <SwitchRow
            label="Sichtbar für alle und von überall, auch im Web"
            // Steht schon an, solange die Warnung offen ist: Sie gilt der gewählten Option (Daria, 07.12.2026).
            // „Ausblenden“ legt ihn zurück, erst „Trotzdem öffentlich“ speichert die Wahl.
            value={!cardOnly || confirming}
            onValueChange={(on) => {
              if (!on) {
                setConfirming(false);
                onChange(true);
              } else if (publicField) {
                setConfirming(true);
              } else {
                onChange(false);
              }
            }}
          />
          {confirming ? (
            <View style={styles.confirm}>
              <Consequences lead={searchWarning(publicField ? [publicField] : [], where, t, slug)} lines={publishConsequences(publicField ? [publicField] : [], where, t)} />
              {/* Die sichere Wahl vorn und gefüllt, wie in der Rückfrage beim Speichern (askPublish, Daria, 07.12.2026) */}
              <Button label={WARNING_BUTTONS.hide} onPress={() => setConfirming(false)} />
              <Button
                label={WARNING_BUTTONS.publish}
                variant="secondary"
                onPress={() => {
                  setConfirming(false);
                  onChange(false);
                }}
              />
            </View>
          ) : null}
        </>
      ) : null}
      {/* Unter dem Hauptschalter, weil er nur für eine ausgeblendete Angabe gilt (Daria, 07.12.2026) */}
      {open && extra && cardOnly && !confirming ? <SwitchRow label={extra.label} value={extra.value} onValueChange={extra.onChange} /> : null}
    </View>
  );
}

/**
 * Mögliche Folgen in Rot (Daria, 07.12.2026: „wenn ich den Schalter anmache und Daten im Web freischalte, müssen damit
 * auf Rot mögliche Konsequenzen angezeigt werden“). Steht an der Stelle der früheren Warnblase unter dem Schalter: Die
 * Blase kennt kein Rot, und zwei Warnungen übereinander sagten dasselbe zweimal. Fehlerrot (`color.accent.error`) wie
 * die Hinweise unter Feldern, Überschrift halbfett, je Folge eine Zeile mit Gedankenstrich und hängendem Einzug.
 */
function Consequences({ lead, lines }: { lead?: string; lines: string[] }) {
  return (
    <View style={styles.consequences} accessibilityRole="alert">
      {/* Wer es dann sieht, im Muster „Alle, die …, sehen …“ (searchWarning), vor den Folgen (Daria, 07.12.2026) */}
      {lead ? <Text style={[styles.consequence, styles.consequencesLead]}>{lead}</Text> : null}
      <Text style={[styles.consequence, styles.consequencesTitle]}>{t(CONSEQUENCES_TITLE)}</Text>
      {lines.map((l) => (
        <View key={l} style={styles.consequenceRow}>
          <Text style={styles.consequence} aria-hidden>
            –
          </Text>
          <Text style={[styles.consequence, styles.consequenceText]}>{l}</Text>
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
export function askPublish(fields: PrivateField[], where: 'web' | 'card', slug?: string): Promise<'publish' | 'hide' | 'cancel'> {
  if (!fields.length) return Promise.resolve('publish');
  return new Promise((resolve) =>
    // Die Rückfrage des Systems kennt kein Rot: die Folgen als Liste unter dem Satz (Daria, 07.12.2026)
    Alert.alert(WARNING_TITLE, [searchWarning(fields, where, t, slug), '', ...publishConsequences(fields, where, t).map((l) => `– ${l}`)].join('\n'), [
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
}));

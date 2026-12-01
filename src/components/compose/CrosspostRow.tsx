import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import {
  CROSSPOST_PLATFORMS,
  EXCLUSIVE_PLATFORMS,
  loadCrosspostAccounts,
  loadCrosspostSelection,
  useCrosspostEnabled,
  type CrosspostAccount,
  type LivePlatform,
} from '../../data/crosspost';
import { themed, color, radius, space, stroke, text } from '../../theme/tokens';
import { Toggle } from '../Form';
import { Text } from '../T';

/**
 * Weiterposten im Erstellen-Blatt öffentlicher Posts (Daria, 13.11.2026): Ist Weiterposten unter Dein Konto ›
 * Funktionen für eine Plattform an, steht sie hier mit Schalter, wie unter Funktionen. Ausschalten gilt nur für
 * diesen Post, die Einstellung bleibt. Ist Weiterposten nirgends an, steht das hier mit Link zu den Funktionen
 * (Daria, 2026-11-15: „Ich sehe hier nicht, ob ich weiterposte“).
 * `off`: die Plattformen, die für diesen Post abgewählt sind.
 * `exclusive`: Post oder Termin in einem exklusiven Schaufenster (Daria, 2026-11-28). Dann steht nur Telegram da,
 * der Post geht mit Link in die App weiter.
 */
export function CrosspostRow({
  off,
  onChange,
  caption = 'Dein Post erscheint auch hier. Abwählen gilt nur für diesen Post.',
  exclusive = false,
}: {
  off: LivePlatform[];
  onChange: (off: LivePlatform[]) => void;
  /** Me-Challenge: „Geht mit dem Nachher weiter …“ (Daria, 2026-11-16) */
  caption?: string;
  exclusive?: boolean;
}) {
  const router = useRouter();
  const enabled = useCrosspostEnabled();
  const [accounts, setAccounts] = useState<CrosspostAccount[]>([]);
  const [selected, setSelected] = useState<LivePlatform[]>([]);

  useEffect(() => {
    if (!enabled) return;
    loadCrosspostAccounts().then(setAccounts);
    loadCrosspostSelection().then(setSelected);
  }, [enabled]);

  const active = CROSSPOST_PLATFORMS.filter(
    (p) =>
      selected.includes(p.key as LivePlatform) &&
      accounts.some((a) => a.platform === p.key) &&
      (!exclusive || EXCLUSIVE_PLATFORMS.includes(p.key as LivePlatform)),
  );
  if (!enabled) return null;
  if (!active.length) {
    return (
      <Pressable
        accessibilityRole="link"
        onPress={() => router.push('/account/features')}
        style={({ pressed }) => [styles.card, styles.offCard, pressed && styles.pressed]}
      >
        <Text style={styles.title}>Weiterposten: aus</Text>
        <Text style={styles.caption}>
          {exclusive
            ? 'Aus exklusiven Schaufenstern geht es nur nach Telegram. Unter Dein Konto › Funktionen verbindest Du Telegram.'
            : accounts.length
              ? 'Keine Plattform ist eingeschaltet. Unter Dein Konto › Funktionen schaltest Du sie ein.'
              : 'Unter Dein Konto › Funktionen verbindest Du BlueSky, Mastodon, Instagram, Facebook, LinkedIn oder Telegram.'}
        </Text>
      </Pressable>
    );
  }

  return (
    <CrosspostCard
      platforms={active.map((p) => ({ key: p.key as LivePlatform, label: p.label, handle: accounts.find((a) => a.platform === p.key)?.handle }))}
      off={off}
      onChange={onChange}
      caption={exclusive ? 'Exklusives Schaufenster: nur Telegram, mit Link in die App. Den Post sehen dort nur Team und Follower:innen.' : caption}
    />
  );
}

/**
 * Die Karte „Weiterposten“ mit einem Schalter je Plattform, ohne Laden. Auch für das Beispiel in der Einführung
 * (Daria, 01.12.2026: „weniger Einstellungen als den Prozess des Crosspostens“).
 */
export function CrosspostCard({
  platforms,
  off,
  onChange,
  caption = 'Dein Post erscheint auch hier. Abwählen gilt nur für diesen Post.',
}: {
  platforms: { key: LivePlatform; label: string; handle?: string }[];
  off: LivePlatform[];
  onChange: (off: LivePlatform[]) => void;
  caption?: string;
}) {
  const toggle = (p: LivePlatform, on: boolean) => onChange(on ? off.filter((x) => x !== p) : [...off.filter((x) => x !== p), p]);
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>Weiterposten</Text>
        <Text style={styles.caption}>{caption}</Text>
      </View>
      {platforms.map((p) => (
        <View key={p.key} style={[styles.row, styles.divider]}>
          <View style={styles.texts}>
            <Text noTranslate style={styles.label}>{p.label}</Text>
            {p.handle ? (
              <Text noTranslate style={styles.caption}>
                {p.handle}
              </Text>
            ) : null}
          </View>
          <Toggle label={p.label} value={!off.includes(p.key)} onValueChange={(on) => toggle(p.key, on)} />
        </View>
      ))}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  card: {
    paddingHorizontal: space[16],
    paddingTop: space[12],
    borderRadius: radius.lg,
    borderWidth: stroke.thin,
    borderColor: color.line.raised,
    backgroundColor: color.bg.surface,
  },
  head: { gap: space[2], paddingBottom: space[8] },
  offCard: { gap: space[2], paddingBottom: space[12] },
  pressed: { opacity: 0.7 },
  title: { ...text.body, color: color.text.primary },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[12], paddingVertical: space[8] },
  divider: { borderTopWidth: stroke.thin, borderTopColor: color.line.hairline },
  texts: { flex: 1, gap: space[2] },
  label: { ...text.body, color: color.text.primary },
  caption: { ...text.caption, color: color.text.secondary },
}));

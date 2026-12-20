import { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/T';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionBar } from '../../components/ActionBar';
import { Button } from '../../components/Button';
import { KaterStage } from '../../components/KaterStage';
import { StageColumn } from '../../components/Stage';
import { useKater } from '../../components/useKater';
import { GroupInviteNotice, useGroupInvite } from '../../components/GroupInvite';
import { useAuth } from '../../data/auth';
import { MAX_MEMBERS, parseInviteCode } from '../../data/groups';
import { inviteNotice } from '../../data/inviteNotice';
import { forgetInvite, rememberInvite } from '../../data/pendingInvite';
import { themed, color, radius, space, stroke, text, groundStyle } from '../../theme/tokens';
import { useAppDimensions, usePageGutter } from '../../theme/layout';
import { useLook } from '../../theme/look';

// Link mit unvollständigem Code: gleich „gibt es nicht“, ohne zu fragen
const UNKNOWN_CODE = { state: 'unknown' } as const;

/** Route `onboarding/welcome`. Figma: `onboarding/welcome`, Upgrade „Nachtschicht“. */
export default function Welcome() {
  useLook();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  // Kleine Android-Handys (z. B. 360 × 740): Kater und Überschrift kleiner, damit der Text ohne Scrollen sichtbar ist (29.10.2026)
  // Gemessen statt nur nach Bildschirmhöhe (03.12.2026, iPhone 17 Pro Max): Mit Statusleiste und Knopfleiste passte der
  // Text auch auf hohen Handys nicht, er endete unten mitten in der Zeile. Ist der Inhalt höher als der Platz, steht die
  // kleine Fassung, und sie bleibt, damit nichts hin und her springt. Passt auch sie nicht, rollt die Seite.
  const [overflow, setOverflow] = useState(false);
  const viewH = useRef(0);
  const contentH = useRef(0);
  const compact = useAppDimensions().height < 800 || overflow;
  // Am Anfang begrüßt der Kater mit Besen (Daria, 22.10.2026)
  const kater = useKater('hallo', 10000);
  const { startTest } = useAuth();
  const [busy, setBusy] = useState(false);
  // Ein Knopf lässt Herzen in der Brille aufgehen (Daria, 02.11.2026). Sie starten, sobald der Finger aufliegt;
  // weiter geht es beim Loslassen ohne Wartezeit (Daria, 2026-11-15: Animation früher, Anmeldung nicht verzögern).
  const [hearts, setHearts] = useState(0);
  const inLove = () => setHearts((n) => n + 1);

  // Einladungslink vor der Anmeldung (Daria, 02.12.2026): Meldung vom System über dem Kater, Code gemerkt bis nach
  // dem Onboarding. Gibt es den Code nicht oder ist die Gruppe voll, vergisst die App ihn wieder.
  const { einladung } = useLocalSearchParams<{ einladung?: string }>();
  const inviteRaw = String(einladung ?? '').trim();
  const inviteCode = inviteRaw ? parseInviteCode(inviteRaw) : null;
  const fetched = useGroupInvite(inviteCode);
  const invite = inviteRaw && !inviteCode ? UNKNOWN_CODE : fetched;
  useEffect(() => {
    if (inviteCode) rememberInvite(inviteCode);
  }, [inviteCode]);
  useEffect(() => {
    if (invite && !inviteNotice(invite, 'welcome', MAX_MEMBERS).usable) forgetInvite();
  }, [invite]);

  // Einmal testen ohne Anmeldung (Daria, 27.10.2026): Testkonto, danach weiter zu „Was möchtest Du tun?“ (Maria, 2026-12-20: Onboarding nur noch Anmelden , Bereiche und „Wohin zuerst?“).
  const test = async () => {
    setBusy(true);
    const failure = await startTest();
    setBusy(false);
    if (failure) {
      Alert.alert('Klappt gerade nicht', failure);
      return;
    }
    router.push('/onboarding/features');
  };
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingHorizontal: gutter }, compact && styles.contentCompact]}
        onLayout={(e) => {
          viewH.current = e.nativeEvent.layout.height;
          if (contentH.current > viewH.current + 1) setOverflow(true);
        }}
        onContentSizeChange={(_w, h) => {
          contentH.current = h;
          if (viewH.current > 0 && h > viewH.current + 1) setOverflow(true);
        }}
      >
        {/* Eine Säule für alles: Blase, Überschrift, Text und Knöpfe auf denselben Kanten (Flex-Regel, Daria, 2026-12-03) */}
        <StageColumn gap={compact ? space[16] : space[24]}>
        <GroupInviteNotice preview={invite} where="welcome" />
        {/* Mit Einladung spricht nur das System, damit nicht zwei Blasen übereinander stehen (Daria, 02.12.2026) */}
        <KaterStage width={compact ? 130 : 190} saying={kater.spruch} take={kater.take} onPress={kater.noch} hearts={hearts} withoutBubble={!!inviteRaw} />
        <Text style={[styles.headline, compact && styles.headlineCompact]} accessibilityRole="header">
          Ahoi.{'\n'}
          <Text style={styles.headlineMuted}>Cat The Käptn sucht eine neue Crew für seinen Kiez.</Text>
        </Text>
        <Text style={styles.body}>
          Ich bin ein alter Mann … hm, Kater. Die Segel hab ich eingeholt, aber zur Ruhe will ich mich nicht setzen. Hilf Deinen Nachbar:innen mit kleinen Challenges.
        </Text>
        <Text style={styles.legal}>
          Testversion ·{' '}
          <Text style={styles.link} accessibilityRole="link" onPress={() => router.push('/legal/impressum')}>
            Impressum
          </Text>{' '}
          ·{' '}
          <Text style={styles.link} accessibilityRole="link" onPress={() => router.push('/legal/datenschutz')}>
            Datenschutz
          </Text>{' '}
          ·{' '}
          <Text style={styles.link} accessibilityRole="link" onPress={() => router.push('/legal/bedingungen')}>
            Bedingungen
          </Text>
        </Text>
        </StageColumn>
      </ScrollView>
      <ActionBar>
        <StageColumn gap={space[8]}>
        {/* Ein Weg für neue und bekannte Konten (Daria, 24.10.2026) */}
        <Button label="Anheuern oder Einloggen" icon="this-way" onPressIn={inLove} onPress={() => router.push('/onboarding/email')} disabled={busy} />
        <Button busy={busy} label="Ohne Anmeldung testen" variant="ghost" onPressIn={inLove} onPress={test} disabled={busy} />
        {/* Wann die Testdaten verschwinden, steht direkt unter dem Button (Daria, 28.10.2026) */}
        <Text style={styles.testHint}>
          Dein Testkonto und alles, was Du postest, verschwinden nach 7 Tagen oder sobald Du Dich abmeldest. Trägst Du vorher eine E-Mail ein, bleibt alles.
        </Text>
        </StageColumn>
      </ActionBar>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  testHint: { ...text.caption, color: color.text.secondary, textAlign: 'center' },
  screen: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle },
  // Rand aus `usePageGutter()` wie auf allen Seiten, Abstände der Teile gibt die Säule (`StageColumn`)
  content: { flexGrow: 1, justifyContent: 'center', paddingVertical: space[24] },
  tile: {
    width: 180,
    height: 180,
    borderRadius: radius.xl,
    backgroundColor: color.bg.surface,
    borderWidth: stroke.ultraThin,
    borderColor: color.line.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Kiez-Look: Unbounded wie die übrigen großen Überschriften (Daria, 2026-11-11), kleiner, da sie breiter läuft.
  // Bühne: alles mittig auf einer Achse wie Kater und Knöpfe (Designprinzipien 2026-11-29, Flex-Regel 2026-12-03)
  headline: { ...text.displayLarge, color: color.text.primary, textAlign: 'center' },
  headlineCompact: { ...text.display, textAlign: 'center' },
  contentCompact: { paddingVertical: space[16] },
  headlineMuted: { color: color.text.secondary },
  body: { ...text.readingLarge, color: color.text.secondary, textAlign: 'center' },
  legal: { ...text.caption, color: color.text.secondary, textAlign: 'center' },
  link: { textDecorationLine: 'underline' },
}));

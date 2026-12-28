import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/T';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionBar } from '../../components/ActionBar';
import { Button } from '../../components/Button';
import { FILM_TOP, StartFilmFrame, useStartFilmSize } from '../../components/StartFilmFrame';
import { StageColumn } from '../../components/Stage';
import { GroupInviteNotice, useGroupInvite } from '../../components/GroupInvite';
import { useAuth } from '../../data/auth';
import { MAX_MEMBERS, parseInviteCode } from '../../data/groups';
import { inviteNotice } from '../../data/inviteNotice';
import { forgetInvite, rememberInvite } from '../../data/pendingInvite';
import { takeWelcomeFilm } from '../../lib/startFilm';
import { katerSaying } from '../../data/kater';
import { themed, color, radius, space, stroke, text, groundStyle } from '../../theme/tokens';
import { usePageGutter } from '../../theme/layout';
import { useLook } from '../../theme/look';

// Link mit unvollständigem Code: gleich „gibt es nicht“, ohne zu fragen
const UNKNOWN_CODE = { state: 'unknown' } as const;

/** Route `onboarding/welcome`. Figma: `onboarding/welcome`, Upgrade „Nachtschicht“. */
export default function Welcome() {
  useLook();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  // Startfilm statt Käptn (Maria Arkadieff, 2026-12-28, Karte „Film wird die Begrüßung“): Läuft er heute noch, spielt er
  // hier (src/app/_layout.tsx gibt ihn weiter), sonst steht sein letztes Bild da. Die Knöpfe stehen gleich darunter.
  const [filmNow] = useState(takeWelcomeFilm);
  const [play, setPlay] = useState(filmNow);
  // Der erste Start des Tages gehört dem Film. Danach steht unter dem Standbild ein liebevoller Spruch des Katers,
  // fett (Maria Arkadieff, 2026-12-28: „Für den zweiten Start und ähnliche Sprüche“, „Liebevoll. Bold.“; Liste
  // „wiederkommen“ in data/kater-sprueche.json).
  const [saying] = useState(() => (filmNow ? null : katerSaying('wiederkommen')));
  // Platz unter dem Film für Spruch (drei Zeilen), Knöpfe und Hinweis, damit am Handy alles ohne Scrollen zu sehen ist.
  // Immer mit Spruch gerechnet, damit der Film beim ersten und zweiten Start gleich groß ist („Position konstant halten“).
  const { film, width, height } = useStartFilmSize(280 + space[40] + 3 * (text.bodyStrong.lineHeight ?? 21));
  const { startTest } = useAuth();
  const [busy, setBusy] = useState(false);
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
      {/* Rechteck an derselben Stelle wie im Startbildschirm für Angemeldete (Maria, 2026-12-28: „Position konstant halten“) */}
      <View style={styles.top}>
        {/* Ganz oben (Maria, 2026-12-28: „Das bitte ganz nach oben“); so breit wie der Film, in der Säule der Knöpfe brach die Zeile am Desktop vor „· Bedingungen“ um */}
        <Text style={[styles.legal, { maxWidth: width + 2 * gutter, paddingHorizontal: gutter }]}>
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
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingHorizontal: gutter }]}>
        <StartFilmFrame film={film} width={width} height={height} play={play} blink={!filmNow} onFail={() => setPlay(false)} />
        {saying ? <Text style={[styles.saying, { maxWidth: width }]}>{saying.text}</Text> : null}
        {/* Einladung auf denselben Kanten wie die Knöpfe (Flex-Regel, Daria, 2026-12-03) */}
        {invite ? (
          <StageColumn>
            <GroupInviteNotice preview={invite} where="welcome" />
          </StageColumn>
        ) : null}
      </ScrollView>
      <ActionBar>
        <StageColumn gap={space[8]}>
        {/* Ein Weg für neue und bekannte Konten (Daria, 24.10.2026) */}
        <Button label="Anheuern oder Einloggen" icon="this-way" onPress={() => router.push('/onboarding/email')} disabled={busy} />
        <Button busy={busy} label="Ohne Anmeldung testen" variant="ghost" onPress={test} disabled={busy} />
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
  // Rand aus `usePageGutter()` wie auf allen Seiten; Film oben, darunter die Einladung mit dem Abstand zwischen Blöcken
  content: { flexGrow: 1, alignItems: 'center', gap: space[40], paddingBottom: space[24] },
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
  legal: { ...text.caption, color: color.text.secondary, textAlign: 'center', alignSelf: 'center', paddingTop: space[16] },
  top: { minHeight: FILM_TOP },
  saying: { ...text.bodyStrong, color: color.text.primary, textAlign: 'center' },
  link: { textDecorationLine: 'underline' },
}));

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { BadgeStepsBar } from '../../components/BadgeOverview';
import { BadgeScene, SCENE_FRAME } from '../../components/BadgeScene';
import { Button } from '@kiezcoins/ui/components/Button';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { BADGES, badgeMeta, badgeSteps, badgeTitle, useMyBadges, type BadgeKind } from '../../data/badges';
import { alertChoiceNotSaved } from '@kiezcoins/daten/lib/errors';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { themed, color, space, text } from '@kiezcoins/ui/theme/tokens';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Route `badges/[kind]`: ein Abzeichen im Detail, aus „Me“ (Daria, 2026-11-02).
 * Erhalten: Die Illustration schwimmt auf den Wellen. Offen: nur das Meer, dazu der Fortschritt.
 * Darunter, warum die Aufgabe wichtig ist.
 */
export default function BadgeDetailScreen() {
  useLook();
  const goBack = useGoBack();
  const router = useRouter();
  // `von=me`: geöffnet aus „Was Du so machst“ (Daria, 2026-12-02: wichtigste Aktion ist dann der Weg zurück)
  const { kind: raw, von } = useLocalSearchParams<{ kind: string; von?: string }>();
  const fromMe = von === 'me';
  const kind = (BADGES.some((b) => b.kind === raw) ? raw : 'pionier') as BadgeKind;
  const { mine, update } = useMyBadges();
  const own = mine?.badges.find((b) => b.badge === kind);
  const meta = badgeMeta(kind);
  const steps = mine && !own ? badgeSteps(kind, mine.progress) : null;
  const [screenWidth, setWidth] = useState(0);

  const choose = async () => {
    await update(kind, { selected: true, visible: true }).catch(alertChoiceNotSaved);
  };

  return (
    <SubScreen
      title={own ? badgeTitle(kind, own.number) : meta.name}
      navigation="back"
      onLeadingPress={goBack}
      actions={
        own || fromMe ? (
          <>
            {own && !own.selected ? <Button label="Am Avatar zeigen" onPress={choose} /> : null}
            {/* Aus „Was Du so machst“ steht der Weg zurück vor „Ein- und ausblenden“ (Daria, 2026-12-02) */}
            {fromMe ? <Button label="Zurück zu „Was Du so machst“" variant={own && !own.selected ? 'secondary' : 'primary'} icon="this-way" iconFlip onPress={goBack} /> : null}
            {own ? <Button label="Ein- und ausblenden" variant="ghost" onPress={() => router.push({ pathname: '/account/profile', params: { abschnitt: 'abzeichen' } })} /> : null}
          </>
        ) : undefined
      }
    >
      {(
        <View style={[styles.scene, { backgroundColor: SCENE_FRAME[kind] }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {screenWidth ? <BadgeScene kind={kind} width={Math.round(screenWidth * 0.87)} variant={own ? 'besitz' : 'meer'} /> : null}
        </View>
      )}

      <View style={styles.block}>
        {own ? (
          <>
            <Text style={styles.status}>{meta.earned}</Text>
            {own.selected ? <Text style={styles.hint}>Am Avatar</Text> : null}
          </>
        ) : (
          <>
            <Text style={styles.status}>{meta.rule}</Text>
            {steps ? <BadgeStepsBar steps={steps} /> : null}
          </>
        )}
      </View>

      <View style={styles.block}>
        <Text style={styles.label}>Darum ist das wichtig</Text>
        <Text style={styles.why}>{meta.why}</Text>
      </View>
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  icon: { alignItems: 'center', paddingVertical: space[24] },
  scene: { width: '100%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  block: { gap: space[8] },
  status: { ...text.title, color: color.text.primary },
  hint: { ...text.captionStrong, color: color.text.secondary },
  label: { ...text.caption, letterSpacing: 1, textTransform: 'uppercase', color: color.text.secondary },
  why: { ...text.reading, color: color.text.primary },
}));

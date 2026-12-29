import { Fragment, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';

import { Button } from './Button';
import { SubScreen } from './SubScreen';
import { Text } from './T';
import { t } from '@kiezcoins/sprache/texts';
import { DESKTOP_MENU_WIDTH } from '../theme/layout';
import { useLook } from '../theme/look';
import { color, space, text, themed } from '../theme/tokens';

type Props = {
  /** Erster Satz mit `{adresse}`, z. B. „Unter „{adresse}“ gibt es im Kalender keine Seite.“ (schon übersetzt) */
  answer: (address: string) => string;
  /** Was die App stattdessen hat und woher eine falsche Adresse kommt (schon übersetzt, Stellen zum Antippen mit `linked`) */
  reasons: (string | ReactNode)[];
  /** Startseite der App, Knopf und Ziel ohne Verlauf */
  home: { path: string; label: string; backLabel: string };
  /** Zweiter Weg, z. B. KiezCoins aus dem Kalender öffnen */
  secondary?: { label: string; onPress: () => void };
};

/**
 * Satz mit Stellen zum Antippen (Maria, 2026-12-28: Nennt ein Text eine Stelle der App, führt er dorthin, „mit Link
 * though (immer!)“). Der übersetzte Satz trägt Platzhalter wie `{heute}`; jeder wird zum Link mit seiner Beschriftung.
 */
export function linked(sentence: string, links: Record<string, { label: string; onPress: () => void }>): ReactNode {
  const parts = sentence.split(/\{(\w+)\}/);
  return parts.map((part, i) => {
    const link = i % 2 === 1 ? links[part] : undefined;
    if (!link) return <Fragment key={i}>{i % 2 === 1 ? `{${part}}` : part}</Fragment>;
    return (
      <Text key={i} style={styles.link} accessibilityRole="link" onPress={link.onPress} translated>
        {link.label}
      </Text>
    );
  });
}

/** Adresse, wie sie im Browser steht (mit `/kalender`), in der App der Pfad im Router */
function useAddress(): string {
  const pathname = usePathname();
  if (Platform.OS === 'web' && typeof window !== 'undefined') return decodeURI(window.location.pathname);
  return pathname;
}

/**
 * Seite für Adressen ohne Seite (Daria, 2026-12-29, Screenshot von /kalender/feed: statt der englischen, schwarzen
 * Standardseite „Unmatched Route“ von Expo Router eine Seite mit genauer Erklärung). Steht im gewählten Look im
 * üblichen Rahmen einer Unterseite: Titel, die Adresse im ersten Satz, danach warum es die Seite nicht gibt und
 * woher so eine Adresse kommt, unten der Weg zur Startseite. Kein „Noch mal versuchen“: Neu laden ändert nichts.
 */
export function NotFound({ answer, reasons, home, secondary }: Props) {
  useLook();
  const router = useRouter();
  const address = useAddress();
  const toHome = () => router.replace(home.path as never);
  const back = router.canGoBack();
  return (
    <SubScreen
      title={t('Seite nicht gefunden')}
      navigation="back"
      onLeadingPress={back ? () => router.back() : toHome}
      backLabel={back ? t('Zurück') : home.backLabel}
      column={DESKTOP_MENU_WIDTH}
      actions={
        <View style={styles.actions}>
          <Button label={home.label} onPress={toHome} />
          {secondary ? <Button label={secondary.label} variant="secondary" iconEnd="external" onPress={secondary.onPress} /> : null}
        </View>
      }
    >
      <View style={styles.block}>
        <Text style={styles.lead} translated>
          {answer(address)}
        </Text>
        {reasons.map((reason, i) => (
          <Text key={i} style={styles.lead} translated>
            {reason}
          </Text>
        ))}
      </View>
    </SubScreen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    block: { gap: space[12] },
    lead: { ...text.body, color: color.text.primary },
    actions: { gap: space[12] },
    link: { textDecorationLine: 'underline' },
  }),
);

import { useEffect, useState } from 'react';
import { whenUntouched } from '../lib/touching';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@kiezcoins/ui/components/T';
import { Image } from 'expo-image';

import type { Challenge } from '../data/types';
import { useDesktop, FEED_INSET } from '@kiezcoins/ui/theme/layout';
import { themed, color, font, radius, size, space, stroke, text } from '@kiezcoins/ui/theme/tokens';
import { Notice } from '@kiezcoins/ui/components/Content';
import { Logo } from '@kiezcoins/ui/components/icons/Brand';
import { Segments, type SegmentLead } from '@kiezcoins/ui/components/Segments';

import { SkeletonTopItem } from '@kiezcoins/ui/components/Skeleton';
import { t } from '@kiezcoins/sprache/texts';
import type { Mode } from '../data/features';

type AppHeaderProps = {
  /** Tipp auf Logo und Kater öffnet „Was Du so machst“. */
  onLogoPress?: () => void;
  /** Langes Drücken aufs Logo öffnet das Demo-Menü (nur für Tests mit Beispieldaten). */
  onLogoLongPress?: () => void;
  /** Bei einer Deiner Challenges bist Du dran: steht nur noch in der Beschriftung für Screenreader. */
  hasTasks?: boolean;
};

/**
 * Figma „AppHeader“, Upgrade „Nachtschicht“: Logo mit Kater in der Mitte. Das Menü liegt in der Tab-Leiste,
 * die Kamera oben rechts ist seit 2026-11-09 weg, Erstellen sitzt in der Leiste unten. Der Kopf scrollt mit dem Feed weg.
 */
export function AppHeader(props: AppHeaderProps) {
  return <KiezHeader {...props} />;
}

/** Tippfläche ums Logo auf mindestens 44 pt Höhe (Logo 28 hoch) */
const LOGO_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

function KiezHeader({ onLogoPress, onLogoLongPress, hasTasks }: AppHeaderProps) {
  const { desktop } = useDesktop();
  // Desktop: Logo und Kater stehen in der Seitenleiste, hier bleibt nur Luft nach oben
  if (desktop) return <View style={styles.desktopTop} />;
  return (
    <View style={styles.header}>
      <Pressable
        onPress={onLogoPress}
        onLongPress={onLogoLongPress}
        accessibilityRole="button"
        accessibilityLabel={hasTasks ? t('Was Du so machst, Du bist dran') : t('Was Du so machst')}
        style={styles.logo}
        hitSlop={LOGO_SLOP}
      >
        {/* Logo mit Kater rechts (Daria, 2026-11-12: neues Logo; 2026-11-15: nach rechts). Ohne gelben Punkt am Kater.
            Desktop: Kopf fällt weg, Logo und Kater stehen in der Seitenleiste (Daria, 2026-11-28, DesktopNav). */}
        <Logo height={28} />
      </Pressable>
    </View>
  );
}

/** Offene öffentliche Posts nach Art (ohne Gruppen und private Posts), für die Zeile unter der Begrüßung */
export type FeedCounts = { challenges: number; me: number; photos: number };

/** „2 Challenges, 1 Me-Challenge und 3 Bilder in Deiner Nähe“; Arten ohne Post fallen weg (Daria, 31.10.2026) */
function countLine(counts: FeedCounts): string {
  const parts = [
    counts.challenges ? t('{n, plural, one {# Challenge} other {# Challenges}}', { n: counts.challenges }) : '',
    counts.me ? t('{n, plural, one {# Me-Challenge} other {# Me-Challenges}}', { n: counts.me }) : '',
    counts.photos ? t('{n, plural, one {# Bild} other {# Bilder}}', { n: counts.photos }) : '',
  ].filter(Boolean);
  if (parts.length === 3) return t('{a}, {b} und {c} in Deiner Nähe', { a: parts[0], b: parts[1], c: parts[2] });
  if (parts.length === 2) return t('{a} und {b} in Deiner Nähe', { a: parts[0], b: parts[1] });
  if (parts.length === 1) return t('{a} in Deiner Nähe', { a: parts[0] });
  return t('Noch nichts in Deiner Nähe');
}

/**
 * Begrüßung nur nach dem Öffnen der App (Daria, 2026-11-14): Drei Minuten nach dem Start verschwindet sie und nimmt
 * keinen Platz mehr ein. Was danach dort steht, ist noch offen; bis dahin bleibt es leer.
 */
const APP_START = Date.now();
const GREETING_MS = 3 * 60 * 1000;
function useGreetingShown(): boolean {
  const [shown, setShown] = useState(() => Date.now() - APP_START < GREETING_MS);
  useEffect(() => {
    if (!shown) return;
    let cancel = () => {};
    const id = setTimeout(() => {
      cancel = whenUntouched(() => setShown(false));
    }, Math.max(0, GREETING_MS - (Date.now() - APP_START)));
    return () => {
      clearTimeout(id);
      cancel();
    };
  }, [shown]);
  return shown;
}

/**
 * Begrüßung über dem Feed: Tageszeit, Ansprache, Kiez und was es in der Nähe gibt, getrennt nach Art.
 * `counts` leer, solange der Feed lädt: Dann steht nur der Kiez da, nicht „Noch nichts“.
 * In „Me & Myself“ ohne Zahlen (`counts` weglassen, Daria, 2026-11-14).
 */
/** Gruß und Zeile darunter als Text, für die Sprechblase des Katers in der rechten Spalte am Desktop (Daria, 2026-11-28) */
export function greetingParts(name: string, kiez?: string, counts?: FeedCounts): { title: string; sub: string } {
  const hour = new Date().getHours();
  const greeting = hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Hallo' : 'Guten Abend';
  return { title: `${t(greeting)}, ${name}`, sub: [kiez, counts ? countLine(counts) : ''].filter(Boolean).join(' · ') };
}

export function FeedGreeting({ name, kiez, counts }: { name: string; kiez?: string; counts?: FeedCounts }) {
  const greetingShown = useGreetingShown();
  const hour = new Date().getHours();
  const greeting = hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Hallo' : 'Guten Abend';
  const sub = [kiez, counts ? countLine(counts) : ''].filter(Boolean).join(' · ');
  if (!greetingShown && !sub) return null;
  return (
    <View style={styles.greeting}>
      {greetingShown ? (
        <Text style={styles.greetingTitle} accessibilityRole="header">
          {greeting},{' '}
          <Text noTranslate style={styles.greetingName}>
            {name}
          </Text>
        </Text>
      ) : null}
      {sub ? <Text style={styles.greetingSub}>{sub}</Text> : null}
    </View>
  );
}

type TopChallengeBarProps = {
  items: Challenge[];
  /** Während des Ladens Platzhalter zeigen; ohne Einträge danach gar nichts. */
  loading?: boolean;
  onItemPress: (id: string) => void;
};

/** Figma „TopChallengeBar“: horizontale Liste aus „TopChallengeItem“. */
export function TopChallengeBar({ items, loading, onItemPress }: TopChallengeBarProps) {
  if (items.length === 0 && !loading) return null;
  if (items.length === 0) {
    // Ladezustand (Figma FeedScreen State=Loading)
    return (
      <View style={[styles.topBar, styles.row]}>
        {[0, 1, 2].map((i) => (
          <SkeletonTopItem key={i} />
        ))}
      </View>
    );
  }
  return (
    <FlatList
      horizontal
      data={items}
      keyExtractor={(item) => item.id}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.topBar}
      style={styles.noGrow}
      renderItem={({ item }) => (
        <Pressable
          onPress={() => onItemPress(item.id)}
          hitSlop={{ top: 4, bottom: 4 }}
          accessibilityRole="button"
          accessibilityLabel={item.title}
          style={styles.topItem}
        >
          <Image source={item.image} style={styles.thumbnail} contentFit="cover" />
          <Text style={styles.topTitle} numberOfLines={1}>
            {item.title}
          </Text>
        </Pressable>
      )}
    />
  );
}

// Der Umschalter selbst steht in `Segments.tsx`; hier weiter exportiert, damit Importe gleich bleiben
export { Segments, type SegmentLead };

export type FeedTab = 'private' | 'nearby' | 'everywhere' | 'wave' | 'completed' | 'groups';

/** Reiter je Modus (data/features.ts): Privat, Gruppe, Kiez, Überall */
/** Desktop: Luft über dem Switch an Stelle des Kopfs mit Logo (die Seitenleiste trägt das Logo) */
export const DESKTOP_TOP = space[20];

export const TAB_OF_MODE: Record<Mode, FeedTab> = { private: 'private', groups: 'groups', kiez: 'nearby', everywhere: 'everywhere' };
export const MODE_OF_TAB: Partial<Record<FeedTab, Mode>> = { private: 'private', groups: 'groups', nearby: 'kiez', everywhere: 'everywhere' };

// Wave und Pleasure sind raus aus der Leiste (Daria, 22.10.2026). Die Filter in feed.tsx bleiben für später.
// Reihenfolge Privat, Gruppe, Kiez (Daria, 27.10.2026)
const tabs: { key: FeedTab; label: string; planned?: boolean }[] = [
  { key: 'private', label: 'Privat' },
  { key: 'groups', label: 'Gruppen' },
  { key: 'nearby', label: 'Kiez' },
  // Rechts im Umschalter (Daria, 29.10.2026)
  { key: 'everywhere', label: 'Überall' },
];

type TabsNavigationProps = {
  selectedKey: FeedTab;
  onChange: (key: FeedTab) => void;
  /** Auswahl lila hervorheben, bis die Person den Umschalter berührt (Erstellen, Daria, 2026-10-31) */
  accent?: boolean;
  /** Sichtbare Modi (Auge in „Dein Konto › Funktionen“, Daria, 27.10.2026) */
  visible: Mode[];
  /** Eintrag im Bereich „Me & Myself“ vor den Reitern, z. B. „Me & Myself“ oder „Routine“; bekommt eine eigene Spur */
  lead?: SegmentLead;
  /** Siehe `Segments` */
  onFullWidth?: (width: number) => void;
};

/**
 * Figma „TabsNavigation“, Upgrade „Nachtschicht“: Segmente auf einer Pille; die Auswahl filtert den Feed.
 * Abgeschaltete Challenge-Typen (data/features.ts) sind gedimmt, lassen sich aber öffnen:
 * Der Feed zeigt dann einen Hinweis und vorhandene Challenges dieses Typs.
 */
export function TabsNavigation({ selectedKey, onChange, visible, accent, lead, onFullWidth }: TabsNavigationProps) {
  const shown = tabs.filter((tab) => visible.some((mode) => TAB_OF_MODE[mode] === tab.key));
  // Nur ein Modus sichtbar und nichts daneben: kein Umschalter
  if (shown.length < 2 && !lead) return null;
  return <Segments tabs={shown} selectedKey={selectedKey} onChange={onChange} accent={accent} lead={lead} onFullWidth={onFullWidth} />;
}

/** Inhalt eines geplanten Reiters: Systemhinweis mit Krabbe, dass das Feature später kommt (Daria, 2026-11-11). */
export function PlannedHint({ title, message }: { title: string; message: string }) {
  return (
    <View style={styles.hint}>
      <Notice feed message={`${t(title)}. ${t(message)}`} />
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  row: { flexDirection: 'row' },
  noGrow: { flexGrow: 0, flexShrink: 0 },
  // Logo rechts (Daria, 2026-11-15, vorher links)
  header: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: FEED_INSET,
    // Etwas Luft zwischen Logo und Begrüßung, Begrüßung mit mehr Luft zu den Umschaltern (Daria, 2026-11-15).
    // Die Zeile ist nur so hoch wie das Logo; die Tippfläche vergrößert hitSlop.
    paddingTop: space[8],
    paddingBottom: space[16],
  },
  desktopTop: { height: DESKTOP_TOP },
  logo: { flexDirection: 'row', alignItems: 'center', gap: space[6] },
  greeting: { paddingHorizontal: FEED_INSET, paddingTop: space[4], paddingBottom: space[16], gap: space[4] },
  greetingTitle: { ...text.display, color: color.text.primary },
  // Ansprache in der Unbounded wie Namen und Hashtags über dem Foto (Daria, 09.11.2026)
  greetingName: { fontFamily: font.onPhoto, letterSpacing: 0 },
  greetingSub: { ...text.body, color: color.text.secondary },
  topBar: { paddingHorizontal: FEED_INSET, paddingTop: space[4], paddingBottom: space[4], gap: space[12] },
  topItem: { width: size.thumbnail, alignItems: 'center', gap: space[4] },
  thumbnail: {
    width: size.thumbnail,
    height: size.thumbnail,
    borderRadius: radius.full,
    borderWidth: stroke.thin,
    borderColor: color.accent.signal,
  },
  topTitle: { ...text.labelXs, color: color.accent.signal, textAlign: 'center', alignSelf: 'stretch' },
  hint: { paddingHorizontal: FEED_INSET },
}));

import { useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { HEADING_SCALE, MAX_FONT_SCALE, Text } from '@kiezcoins/ui/components/T';

import { themed, color, page, size, space, text, groundStyle, stroke } from '@kiezcoins/ui/theme/tokens';
import { xHeightTop } from '@kiezcoins/ui/theme/fontMetrics';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { t } from '@kiezcoins/sprache/texts';
import { SectionIndexAside, SectionIndexButton, SectionIndexMenu, useSectionIndex } from '@kiezcoins/ui/components/SectionIndex';
import { DesktopAside } from '@kiezcoins/ui/components/DesktopAside';
import { useDesktop, usePageGutter } from '@kiezcoins/ui/theme/layout';
import { useBackLabel } from '../lib/backLabel';

type NavigationBarProps =
  | {
      title: string;
      subtitle?: string;
      /** `back` = Push-Navigation (Pfeil), `close` = Modal schließen (X) */
      variant: 'back' | 'close';
      onLeadingPress: () => void;
      /** Rechts statt des leeren Platzes, z. B. „Verwalten“ im Schaufenster */
      trailing?: ReactNode;
      /** Ab 1200 px: Titel über „Auf dieser Seite“ in der rechten Spalte, z. B. „Schaufenster verwalten“ */
      asideTitle?: string;
      /** Direkt hinter dem Titel, z. B. „Teilen“ im Schaufenster (Daria, 02.12.2026) */
      afterTitle?: ReactNode;
      /** Sagt, wohin der Pfeil führt, z. B. „Zurück zu den anderen Gruppen“; Pfeil vor dem Text (Weg zurück) */
      backLabel?: string;
      /** Icon-Knopf ganz rechts, hinter dem Schnellsprung, z. B. die Lupe der Suche in „Dein Konto“ (28.12.2026) */
      tool?: ReactNode;
      /**
       * Das Werkzeug braucht die ganze Breite, etwa die Lupe, die zum Suchfeld geworden ist (Maria Arkadieff, 28.12.2026:
       * „Suchleiste muss dort sein, wo Lupe stand“). Titel und Listen-Icon treten so lange zurück, vom Weg zurück steht
       * nur der Pfeil, sonst bliebe dem Feld nicht einmal Platz für seinen Platzhalter.
       */
      toolWide?: boolean;
    }
  | {
      /** `feed` = Abschluss-Screen: kein Zurück, rechts „Zum Feed“ */
      variant: 'feed';
      onLeadingPress: () => void;
      title?: undefined;
      subtitle?: undefined;
      trailing?: undefined;
      asideTitle?: undefined;
      afterTitle?: undefined;
      backLabel?: undefined;
      tool?: undefined;
      toolWide?: undefined;
    };

/**
 * Kopf im Raster der Seitenleiste: Pfeil auf Zeile 1, Titel auf Zeile 2. Ab 1200 px immer, darunter am Desktop, wenn kein
 * Bild im Kopf steht (Maria Arkadieff, 2026-12-30, „Deine Visitenkarten“: „Layout Grid“). Jede Seite, die ihren Titel
 * selbst setzt, fragt hier, damit Kopfzeile und Titel nie verschiedenen Rastern folgen.
 */
export function useHeadGrid() {
  const { desktop, wideNav } = useDesktop();
  return wideNav || (desktop && !page.head.illustration);
}

/**
 * Figma „NavigationBar“ (Back, Close, Feed): Kopfzeile von Unterseiten.
 * Hat die Seite mindestens zwei Abschnitte, öffnen das Listen-Icon rechts und ein Tipp auf den Titel den
 * Schnellsprung zu den Abschnitten (SectionIndex.tsx, Daria, 2026-11-18). Ein eigenes `trailing` hat Vorrang vor dem Icon.
 */
export function NavigationBar({ title, subtitle, variant, onLeadingPress, trailing, asideTitle, afterTitle, backLabel, tool, toolWide }: NavigationBarProps) {
  const found = useSectionIndex();
  // Jede Unterseite sagt, wohin der Pfeil führt (Maria Arkadieff, 2026-12-21). Nur ohne Titel in der Leiste: Steht dort
  // ein Titel, bliebe für beides kein Platz; der Seitentitel steht dann darunter (`PageHead`).
  const autoLabel = useBackLabel();
  const label = backLabel ?? (variant === 'back' && !title ? autoLabel : undefined);
  // Ab 1200 px stehen die Abschnitte fest in der rechten Spalte; Kopf im Raster: `useHeadGrid`
  const { wideNav } = useDesktop();
  const grid = useHeadGrid();
  const gutter = usePageGutter();
  const sections = wideNav || toolWide ? null : found;
  // Der Name des Wegs zurück weicht dem Feld; der Pfeil bleibt und sagt ihn weiter an (`accessibilityLabel`). Auch am
  // Desktop: Die Inhaltsspalte ist 420 breit, neben „Zurück zum Feed“ blieben dem Feld 210, zu wenig für den Platzhalter.
  const named = !!label && !toolWide;
  const { fontScale } = useWindowDimensions();
  const bar = useRef<View>(null);
  const [menuTop, setMenuTop] = useState<number | null>(null);
  const openSections = () =>
    bar.current?.measureInWindow((_x, y, _w, h) => setMenuTop(y + h));
  if (variant === 'feed') {
    return (
      <Pressable
        style={[styles.bar, { paddingHorizontal: gutter }]}
        onPress={onLeadingPress}
        accessibilityRole="link"
        accessibilityLabel={t('Zum Feed')}
        hitSlop={{ top: 4, bottom: 4 }}
      >
        <View style={styles.trailingSpace} />
        <View style={styles.titleBlock}>
          <Text style={styles.feedLabel}>Zum Feed</Text>
        </View>
        <View style={[styles.trailingSpace, styles.center]}>
          <Icon name="chevron-right" />
        </View>
      </Pressable>
    );
  }
  const titleText = (
    <Text maxFontSizeMultiplier={HEADING_SCALE} style={[styles.title, afterTitle ? styles.titleShrink : null]} numberOfLines={1}>
      {title}
    </Text>
  );
  const titleContent = (
    <>
      {afterTitle ? (
        <View style={styles.titleRow}>
          {titleText}
          {afterTitle}
        </View>
      ) : (
        titleText
      )}
      {subtitle ? (
        <Text style={styles.subtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      ) : null}
    </>
  );
  return (
    <View ref={bar} style={[styles.bar, grid && styles.barWide, { paddingHorizontal: gutter }]} collapsable={false}>
      {variant === 'back' && named ? (
        // Weg zurück mit Namen (Daria, 02.12.2026: „Zurück zu den anderen Gruppen“): Pfeil vor dem Text, wie „‹ Deine Gruppen“
        <Pressable
          style={({ pressed }) => [styles.backLabelled, pressed && styles.pressed]}
          onPress={onLeadingPress}
          accessibilityRole="link"
          accessibilityLabel={label}
          hitSlop={{ top: 4, bottom: 4 }}
        >
          <Icon name="chevron-left" />
          {/* Große Systemschrift: Zeile bricht um statt „Back to your lock tim…“ (2026-12-30, Simulator Englisch/Russisch) */}
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.backText} numberOfLines={fontScale > 1 ? undefined : 1}>
            {label}
          </Text>
        </Pressable>
      ) : (
        <IconButton
          icon={variant === 'back' ? 'chevron-left' : 'close'}
          accessibilityLabel={variant === 'back' ? label ?? t('Zurück') : t('Schließen')}
          onPress={onLeadingPress}
          style={styles.leading}
        />
      )}
      {toolWide ? null : sections ? (
        <Pressable
          style={({ pressed }) => [styles.titleBlock, styles.titlePress, pressed && styles.pressed]}
          onPress={openSections}
          accessibilityRole="button"
          accessibilityHint={t('Zeigt die Abschnitte dieser Seite')}
        >
          {titleContent}
        </Pressable>
      ) : (
        <View style={[styles.titleBlock, grid && styles.titleWide]} accessibilityRole="header">
          {titleContent}
        </View>
      )}
      {trailing ? (
        <View style={styles.trailingText}>{trailing}</View>
      ) : sections ? (
        <View style={tool ? null : styles.trailingIcon}>
          <SectionIndexButton onPress={openSections} />
        </View>
      ) : tool ? null : (
        <View style={[styles.trailingSpace, styles.trailingIcon]} />
      )}
      {/* Ganz rechts auf der Kante: So bleibt der Knopf stehen, auch wenn das Listen-Icon davor wegfällt (etwa bei einer
          Suche mit Treffern in nur einem Abschnitt) */}
      {tool ? <View style={toolWide ? styles.toolWide : styles.trailingIcon}>{tool}</View> : null}
      {wideNav && found ? (
        <DesktopAside>
          <SectionIndexAside entries={found} title={asideTitle ? t(asideTitle) : undefined} />
        </DesktopAside>
      ) : null}
      {sections && menuTop != null ? (
        <SectionIndexMenu entries={sections} anchor={menuTop} onClose={() => setMenuTop(null)} />
      ) : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  /**
   * Kopfzeile auf den Kanten des Inhalts (Daria, 2026-11-29: „Again - grid“): Die Leiste rückt so weit ein wie der
   * Inhalt darunter (`usePageGutter`). Die Spitze des Pfeils steht auf der linken Kante, ein Textknopf rechts wie
   * „Verwalten“ endet auf der rechten Kante. Die Tippfläche ragt dafür über die Kante hinaus.
   */
  bar: {
    minHeight: 52,
    paddingVertical: space[4],
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: color.bg.screen, ...groundStyle,
    // Über dem Inhalt darunter, damit ein offener Mini-Fan hinter dem Titel nicht vom Inhalt verdeckt wird
    zIndex: 10,
  },
  titleBlock: { flex: 1, alignItems: 'center' },
  // Zeile 1 des Desktop-Rasters: 48 px hoch ab 28 px, darunter 48 px bis zum Inhalt (ROW_TWO in DesktopNav.tsx). Der
  // Inhalt beginnt meist mit dem Seitentitel, und der steht mit seinen Kleinbuchstaben auf Zeile 2 (Maria, 2026-12-21:
  // „bei Text immer die Line-Height so setzen, dass die kleinen Buchstaben die Höhe ausfüllen“). Der Rollbereich
  // beginnt deshalb um den Raum über den Kleinbuchstaben früher, sonst schnitte er den Titel oben ab. Die Haarlinie
  // unter der Leiste zählt mit.
  barWide: { minHeight: space[48], height: space[48], padding: 0, marginTop: space[24] + space[4], marginBottom: space[48] - stroke.thin - xHeightTop(text.pageTitle) },
  titleWide: { alignItems: 'flex-start', paddingLeft: space[4] },
  titlePress: { minHeight: size.touchTarget, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  title: { ...text.title, color: color.text.primary, textAlign: 'center' },
  subtitle: { ...text.caption, color: color.text.secondary, textAlign: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space[12], maxWidth: '100%' },
  titleShrink: { flexShrink: 1 },
  // Tippfläche 44, Icon 24 mittig (10), Spitze des Pfeils 8,8 im Icon: 18 nach links, dann steht die Spitze auf der Kante
  leading: { marginLeft: -18 },
  // Gleiche Kante wie der Pfeil allein: Spitze auf der Kante (Icon 24, Spitze bei 8), Text 4 dahinter
  backLabelled: { flexDirection: 'row', alignItems: 'center', gap: space[4], minHeight: size.touchTarget, marginLeft: -8, flexShrink: 1 },
  backText: { ...text.buttonDarkOnLight, color: color.text.primary, flexShrink: 1 },
  // Icon rechts: sichtbare Linie des Icons auf der Kante (gemessen am Listen-Icon); Textknopf: sein Innenabstand von 12 ragt über die Kante
  trailingIcon: { marginRight: -4 },
  trailingText: { marginRight: -space[12] },
  // Feld zwischen dem Weg zurück und der rechten Kante, mit dem Abstand von Feldern zu ihrem Nachbarn
  toolWide: { flex: 1, flexDirection: 'row', marginLeft: space[12] },
  trailingSpace: { width: size.touchTarget, height: size.touchTarget },
  center: { alignItems: 'center', justifyContent: 'center' },
  feedLabel: { ...text.buttonDarkOnLight, color: color.text.primary, textAlign: 'center' },
}));

import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { ScrollView } from './Scroll';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { themed, color, page, space, text, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { xHeightTop } from '@kiezcoins/ui/theme/fontMetrics';
import { useDesktop, usePageGutter, useReachesEdge } from '@kiezcoins/ui/theme/layout';
import { ActionBar } from '@kiezcoins/ui/components/ActionBar';
import { EditButton } from '@kiezcoins/ui/components/ActionMenu';
import { DesktopAside } from '@kiezcoins/ui/components/DesktopAside';
import { CrownIcon } from '@kiezcoins/ui/components/icons/Brand';
import { KeyboardArea } from '@kiezcoins/ui/components/Keyboard';
import { NavigationBar, useHeadGrid } from '@kiezcoins/ui/components/NavigationBar';
import { ROW_TWO } from '@kiezcoins/ui/components/desktopColumns';
import { Icon, type IconName } from '@kiezcoins/ui/components/icons/Icon';
import { KaterCircle } from '@kiezcoins/ui/components/icons/KaterCircle';
import { HEADING_SCALE, Text } from '@kiezcoins/ui/components/T';
import { unbreakablePieces, useWordFit } from '@kiezcoins/ui/components/WordFit';
import { NudgeScrollProvider, useNudgeScroll } from '@kiezcoins/ui/components/Nudge';
import { SectionIndexProvider } from '@kiezcoins/ui/components/SectionIndex';
import { PageSearchBar, type PageSearch } from '@kiezcoins/ui/components/SearchField';
import { t } from '@kiezcoins/sprache/texts';
import { useRegisterTitle } from '@kiezcoins/ui/lib/backLabel';

type SubScreenProps = {
  title: string;
  /**
   * Der Inhalt beginnt mit einem eigenen Seitenkopf (`PageHead` als erstes Kind, z. B. bei eigener Kopfzeile oder im
   * Index der Gruppen): Dann fällt der obere Abstand der Rollfläche weg, wie beim Kopf aus `title`. Der Kopf steht so in
   * der Rollfläche, ohne mit negativem Rand zurückgezogen zu werden (2026-12-30, Regel „Jedes Element steht in Flex
   * oder Grid“).
   */
  ownHead?: boolean;
  subtitle?: string;
  navigation: 'back' | 'close';
  onLeadingPress: () => void;
  /** Buttons für die ActionBar */
  actions?: ReactNode;
  /** Knöpfe der ActionBar auch am Desktop untereinander */
  actionsStacked?: boolean;
  children: ReactNode;
  /** Eigener Kopf statt NavigationBar, z. B. ein eigener Kopf */
  header?: ReactNode;
  /** Rechts in der Kopfzeile, z. B. „Visitenkarte verwalten“; der Seitentitel bleibt */
  trailing?: ReactNode;
  /** Schwebende untere Leiste (TabBar), z. B. auf „Dein Konto“. Der Inhalt bekommt unten Platz dafür. */
  tabBar?: ReactNode;
  /** Eigenes Motiv im Seitenkopf statt des Katers, nur in Looks mit Illustration im Kopf */
  motif?: PageMotif;
  /** Überschrift direkt umbenennen: Stift nach dem Titel, Tippen macht die Überschrift zum Eingabefeld */
  rename?: PageRename;
  /** Name des Wegs zurück neben dem Pfeil, z. B. „Zurück zu den anderen Gruppen“; leer: nur der Pfeil, wenn das Ziel keinen Namen hat */
  backLabel?: string;
  /** Suche in der Seite: Lupe im Kopf, das Feld fährt unter dem Seitentitel aus (z. B. „Dein Konto“) */
  search?: PageSearch;
  /**
   * Breite der Spalte am Desktop für Apps ohne Rahmen mit Seitenleiste (Kalender, 2026-12-29): Kopf und Inhalt stehen
   * so breit wie in KiezCoins mittig im Fenster, die Rollfläche bleibt fensterbreit, damit ihr Balken am Fensterrand
   * steht. In KiezCoins gibt `DesktopFrame` die Breite vor, dort bleibt das leer.
   */
  column?: number;
};

/** Stift = direkt bearbeiten (Daria, 2026-12-02, Gruppe: „Stift hier“). Speichert beim Verlassen oder mit Enter, Esc bricht ab. */
export type PageRename = { label: string; maxLength: number; onSave: (value: string) => void };

/**
 * Aufbau aller Unterseiten aus Figma: NavigationBar (fest), Inhalt in `scroll-y-auto`
 * (Abstand 16, unten 24) und ActionBar (fest, bleibt über der Tastatur, Keyboard.tsx).
 */
/**
 * Seitenkopf aller Unterseiten (Daria, 2026-11-28). Die Überschrift steht groß in der Unbounded in zwei Zeilen. Der
 * Kiez-Look bildet daneben eine Illustration aus: den Kater-Avatar oder das Motiv der Seite, groß und angeschnitten.
 * Sie ist das eine laute Element der Seite. Andere Looks zeigen den Kopf ohne Illustration (`page.head`). Lange Wörter
 * stehen kleiner. `note`: leise Zeile unter der Überschrift. `fixed`: Der Kopf steht außerhalb eines Rollbereichs und
 * bringt seine Ränder selbst mit.
 *
 * Linie und Anschnitt (Daria, 2026-11-29: „Das sieht nicht alligned aus“, „Illustration angeschnitten“):
 * - Die Überschrift steht auf der Linie des Inhalts. `inset` ist der Seitenrand der Seite, ohne Angabe `usePageGutter()`.
 * - Angeschnitten wird die Illustration nur dort, wo der Kopf bis an den Rand des Fensters reicht (`useReachesEdge`).
 *   Endet der Kopf an einer Kante mitten im Fenster (Desktop-Spalte, schmaler Rahmen, breite Seite), steht sie ganz
 *   und an der rechten Linie.
 * - Sehr lange Zeilen lassen dem Kater wenig Platz. Er steht dann kleiner, statt als Streifen am Rand zu enden.
 */
/**
 * So viele Zeichen stehen am Desktop in einer Zeile im Rang Titel (34 px Unbounded auf 620 px Lesebreite abzüglich
 * Seitenrand): neben der Illustration bleiben etwa 370 px, ohne sie 572 px. Gemessen: 16 Zeichen „Was Du so machst“ sind 266 px.
 */
const DESKTOP_TITLE_FIT = { besideArt: 18, full: 30 };

/** Eigenes Motiv im Seitenkopf: eines von Darias Symbolen, riesig und angeschnitten, in der Farbe des Bereichs */
export type PageMotif = { icon: IconName | 'crown'; tint: string };

/**
 * Bild des Seitenkopfs in der rechten Spalte (ab 1200 px): groß und ganz, oben auf der Höhe der Überschrift. Breite
 * Fenster füllen den Platz neben der Spalte, statt ihn leer zu lassen (Daria, 2026-11-29: „Wieso ist da ein
 * riesenstreifen leer in der Mitte?“). Die Seite selbst zeigt im Kopf dann nur die Überschrift.
 */
function PageHeadAside({ motif }: { motif?: PageMotif }) {
  return (
    <View style={styles.asideArt} pointerEvents="none">
      {motif ? (
        <View style={styles.asideMotif}>
          {motif.icon === 'crown' ? <CrownIcon height={220} fill={motif.tint} /> : <Icon name={motif.icon} size={200} color={motif.tint} />}
        </View>
      ) : (
        <KaterCircle size={240} glass={color.bg.screen} />
      )}
    </View>
  );
}

/**
 * `aside`: Element rechts neben der Überschrift, so hoch wie sie, statt der Illustration (z. B. die Kachel „Einfach in
 * die App“ in `onboarding/start`, Maria Arkadieff, 2026-12-20).
 */
/**
 * Desktop ab 1200 px, darunter ohne Illustration im Kopf: Abstand vom Beginn der Zeile 2 (`ROW_TWO`) bis zur Oberkante der Zeile
 * des Seitentitels. Negativ: Der Titel steht mit seinen Kleinbuchstaben auf Zeile 2 (Maria, 2026-12-21: „bei Text immer
 * die Line-Height so setzen, dass die kleinen Buchstaben die Höhe ausfüllen“). Seiten ohne `SubScreen` (Chats) setzen
 * ihren Titel damit auf dieselbe Höhe wie alle anderen.
 */
export const pageHeadDeskTop = (style: { fontFamily?: string; fontSize?: number; lineHeight?: number } = text.pageTitle) => -xHeightTop(style);

type TitleStyle = { fontFamily?: string; fontSize?: number; lineHeight?: number };
/**
 * Titelraster für alle Seiten an einer Stelle (Maria Arkadieff, 2026-12-30: „Und das kann man nicht als Varianten
 * entsprechender Vorlagen abdecken?“). Keine Seite rechnet mehr selbst mit `ROW_TWO` oder den x-Höhen.
 *
 * `titleOnRowTwo`: Ein Titel im Rang `style` direkt unter der Kopfzeile (`NavigationBar`) rückt um diesen Wert
 * (marginTop), damit seine Kleinbuchstaben auf Zeile 2 stehen. Gilt, wo `useHeadGrid()` wahr ist. `PageHead` nutzt es
 * für seine drei Ränge, das Schaufenster für seinen Namen im Rang `display`.
 */
export const titleOnRowTwo = (style: TitleStyle = text.pageTitle) => -space[16] + xHeightTop(text.pageTitle) - xHeightTop(style);
/**
 * `titleTopWithoutBar`: Spalten und Seiten ohne Kopfzeile darüber (Chats & Freund:innen, Gespräch daneben, Kater,
 * „Was Du so machst“). Abstand vom Anfang der Spalte bis zur Oberkante der Titelzeile, am ganzen Desktop. Mit
 * `rowHeight` steht ein Element dieser Höhe (Avatar 36) mittig auf der Titelzeile.
 */
export const titleTopWithoutBar = (style: TitleStyle & { lineHeight: number } = text.pageTitle, rowHeight?: number) =>
  ROW_TWO + pageHeadDeskTop(style) + (rowHeight == null ? 0 : (style.lineHeight - rowHeight) / 2);

/**
 * `asideMinWidth`: So schmal darf das Element neben der Überschrift höchstens werden. Bleibt neben der Überschrift
 * weniger Platz, steht es darunter (große Systemschrift, Maria Arkadieff, 2026-12-23: „auch wenn jemand die Schriftart
 * künstlich hochstellt“).
 */
export function PageHead({ title, note, fixed, motif, inset: insetProp, rename, aside, asideMinWidth = 0 }: { title: string; note?: string; fixed?: boolean; motif?: PageMotif; inset?: number; rename?: PageRename; aside?: ReactNode; asideMinWidth?: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  // So heißt diese Seite im „‹ Zurück zu …“ der Seiten danach (lib/backLabel.ts)
  useRegisterTitle(title);
  const gutter = usePageGutter();
  // Ab 1200 px steht das Bild in der rechten Spalte, nicht im Kopf
  const { desktop, wideNav } = useDesktop();
  // Titel auf Zeile 2, wie die Kopfzeile (NavigationBar): ab 1200 px immer, darunter ohne Bild im Kopf
  const grid = useHeadGrid();
  const inset = insetProp ?? gutter;
  const whole = !useReachesEdge();
  const words = title.split(' ');
  // Umbruch an dem Leerzeichen, das der Mitte am nächsten liegt
  let best = 1;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ').length;
    if (Math.abs(a - title.length / 2) < Math.abs(words.slice(0, best).join(' ').length - title.length / 2)) best = i;
  }
  // Desktop: eine Zeile im Rang Titel, solange sie passt (Audit A1, 2026-11-29). Der Umbruch am mittleren Leerzeichen
  // ist ein Handy-Muster, auf 620 px Lesebreite bricht „Gruppe gründen“ sonst grundlos um. Neben der Illustration
  // (unter 1200 px, nur Kiez) ist weniger Platz als ohne sie.
  // Gemessen, nicht nur gezählt: In einer schmalen Spalte (Vorlage „Ablauf“, 320) passen auch kürzere Titel nicht in
  // eine Zeile. Dann bricht der Titel am mittleren Leerzeichen wie am Handy, statt dass der Browser ein Wort allein in
  // die Mitte stellt („Darf ich Dich / mal / anschauen?“, 2026-12-28).
  const ranks = [text.pageTitle, text.pageTitleLong, text.pageTitleVeryLong];
  const single = useWordFit([title], ranks.slice(0, 1), 0, 0, HEADING_SCALE);
  const overflows = single.space > 0 && single.widths[0] !== undefined && single.widths[0] > single.space - inset * 2;
  const oneLine = desktop && !overflows && title.length <= (page.head.illustration && !wideNav ? DESKTOP_TITLE_FIT.besideArt : DESKTOP_TITLE_FIT.full);
  const lines = oneLine || words.length <= 1 ? [title] : [words.slice(0, best).join(' '), words.slice(best).join(' ')];
  const longest = Math.max(...lines.map((l) => l.length));
  // Stufe nach Länge (Zeichen je Zeile), dann gemessen: Passt das längste Wort auch so nicht in die Breite, etwa bei
  // großer Systemschrift, wird der Titel eine Stufe kleiner (WordFit). Mit der Systemschrift wächst er höchstens um
  // `HEADING_SCALE` (weniger als Fließtext), sonst brach bei größter Schrift auch die kleinste Stufe mitten im Wort („Sperrzeite/n“, Digital
  // Detox im Simulator, 2026-12-30). Getrennt wird nur an Wortfugen (`translated`).
  const byLength = oneLine ? 0 : longest > page.head.titleFit.heading ? 2 : longest > page.head.titleFit.title ? 1 : 0;
  const [afterWidth, setAfterWidth] = useState(0);
  const fit = useWordFit(unbreakablePieces(title, true), ranks, byLength, inset * 2 + (rename ? afterWidth + space[8] : 0), HEADING_SCALE);
  const rank = fit.rank;
  const long = rank >= 1;
  const veryLong = rank >= 2;
  // Daneben ist zu wenig Platz: Das Element steht unter der Überschrift
  const lineFit = useWordFit(lines, ranks, rank, 0, HEADING_SCALE);
  const asideBelow = !!aside && fit.space > 0 && lineFit.widths[rank] !== undefined && fit.space - inset * 2 - lineFit.widths[rank] - space[16] < asideMinWidth;
  const titleStyle = [styles.pageHeadTitle, long && styles.pageHeadTitleLong, veryLong && styles.pageHeadTitleVeryLong];
  return (
    <View onLayout={(e) => { fit.onSpace(e); single.onSpace(e); }} style={[styles.pageHead, { paddingHorizontal: inset, marginHorizontal: -inset }, fixed && styles.pageHeadFixed, grid && [styles.pageHeadNoArt, { marginTop: titleOnRowTwo(veryLong ? text.pageTitleVeryLong : long ? text.pageTitleLong : text.pageTitle) + space[16] }]]}>
      {fit.probe}
      {desktop ? single.probe : null}
      {aside ? lineFit.probe : null}
      {aside || !page.head.illustration ? null : wideNav ? <DesktopAside><PageHeadAside motif={motif} /></DesktopAside> : motif ? (
        <View style={[styles.pageHeadMotif, whole && { right: inset + space[4] }]} pointerEvents="none">
          {motif.icon === 'crown' ? <CrownIcon height={132} fill={motif.tint} /> : <Icon name={motif.icon} size={112} color={motif.tint} />}
        </View>
      ) : (
        <View style={[styles.pageHeadCat, veryLong && styles.pageHeadCatSmall, whole && { right: inset }]} pointerEvents="none">
          <KaterCircle size={whole ? (veryLong ? 132 : 170) : veryLong ? 112 : long ? 170 : 190} glass={color.bg.screen} />
        </View>
      )}
      {draft !== null && rename ? (
        <TextInput
          autoFocus
          maxFontSizeMultiplier={HEADING_SCALE}
          accessibilityLabel={t(rename.label)}
          value={draft}
          onChangeText={setDraft}
          maxLength={rename.maxLength}
          returnKeyType="done"
          onSubmitEditing={(e) => e.currentTarget?.blur?.()}
          onKeyPress={(e) => {
            if ((e.nativeEvent as { key?: string }).key === 'Escape') setDraft(null);
          }}
          onBlur={() => {
            const next = draft.trim();
            setDraft(null);
            if (next && next !== title) rename.onSave(next);
          }}
          style={[styles.pageHeadTitle, styles.pageHeadInput, long && styles.pageHeadTitleLong, veryLong && styles.pageHeadTitleVeryLong]}
        />
      ) : rename ? (
        // Der Stift steht auf der letzten Zeile der Überschrift, mittig zu ihrer Zeilenhöhe
        <View style={styles.pageHeadRow}>
          <Text translated maxFontSizeMultiplier={HEADING_SCALE} style={[titleStyle, styles.pageHeadShrink]} accessibilityRole="header">
            {lines.join('\n')}
          </Text>
          <View onLayout={(e) => setAfterWidth(e.nativeEvent.layout.width)} style={[styles.pageHeadAfter, { height: (veryLong ? text.pageTitleVeryLong : long ? text.pageTitleLong : text.pageTitle).lineHeight }]}>
            <EditButton ink={color.text.primary} label={rename.label} onPress={() => setDraft(title)} />
          </View>
        </View>
      ) : aside ? (
        <View style={asideBelow ? styles.pageHeadAsideBelow : styles.pageHeadAside}>
          <Text translated maxFontSizeMultiplier={HEADING_SCALE} style={[titleStyle, styles.pageHeadShrink]} accessibilityRole="header">
            {lines.join('\n')}
          </Text>
          {aside}
        </View>
      ) : (
        <Text translated maxFontSizeMultiplier={HEADING_SCALE} style={titleStyle} accessibilityRole="header">
          {lines.join('\n')}
        </Text>
      )}
      {note ? <Text noTranslate style={styles.pageHeadNote}>{note}</Text> : null}
    </View>
  );
}

export function SubScreen({ title, ownHead, subtitle, navigation, onLeadingPress, actions, children, header, trailing, tabBar, motif, rename, actionsStacked, backLabel, search, column }: SubScreenProps) {
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const { desktop: deskActions } = useDesktop();
  const columnStyle = column && deskActions ? { width: '100%' as const, maxWidth: column, alignSelf: 'center' as const } : null;
  // Deaktivierte Buttons können zu dem Feld scrollen, das noch fehlt (Nudge.tsx)
  const scrollRef = useRef<ScrollView>(null);
  const nudgeScroll = useNudgeScroll(scrollRef);
  // Liegt Inhalt unter der festen Leiste? Dann zeigt eine Linie ihre Unterkante (Daria, 2026-11-29, Visitenkarte)
  const [scrolled, setScrolled] = useState(false);
  // Die Suche filtert die Seite, ihre Treffer beginnen oben: Die Seite rollt beim Öffnen dorthin
  const searchOpen = !!search?.open;
  // Solange das Feld steht oder in die Lupe zurückfährt, gehört ihm der Kopf (`PageSearchBar`)
  const [searchWide, setSearchWide] = useState(searchOpen);
  useEffect(() => {
    if (searchOpen) scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [searchOpen]);
  return (
    // Abschnittsüberschriften im Inhalt melden sich für den Schnellsprung im Kopf an (SectionIndex.tsx)
    <SectionIndexProvider>
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={columnStyle}>
        {header ?? <NavigationBar title="" variant={navigation} onLeadingPress={onLeadingPress} trailing={trailing} backLabel={backLabel ? t(backLabel) : backLabel} tool={search ? <PageSearchBar search={search} onWideChange={setSearchWide} /> : undefined} toolWide={!!search && searchWide} />}
      </View>
      <View style={[styles.barLine, scrolled && styles.barLineOn, columnStyle]} />
      <KeyboardArea style={styles.flex}>
        <NudgeScrollProvider value={nudgeScroll}>
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={[styles.content, (ownHead || (!header && title)) && styles.contentUnderHead, { paddingHorizontal: gutter }, columnStyle, tabBar ? styles.contentTabBar : null]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          scrollEventThrottle={32}
          onScroll={(e) => {
            const y = e.nativeEvent.contentOffset.y;
            nudgeScroll.onScroll(y);
            if (y > 2 !== scrolled) setScrolled(y > 2);
          }}
        >
          {!header && title ? <PageHead title={t(title)} note={subtitle ? t(subtitle) : undefined} motif={motif} rename={rename} /> : null}
          {children}
          {/* Am Desktop steht die Hauptaktion direkt unter dem Inhalt, nicht unten am Fensterrand: Sonst liegt zwischen
              Formular und Knopf eine leere Fläche (Daria, 2026-11-29). Muster für den Daumen gibt es nur am Handy. */}
          {actions && deskActions ? <ActionBar inline stacked={actionsStacked}>{actions}</ActionBar> : null}
        </ScrollView>
        {/* Die ActionBar gehört dazu: Enter im letzten Feld springt zu ihrem Haupt-Button */}
        {actions && !deskActions ? <ActionBar>{actions}</ActionBar> : tabBar || actions ? null : <View style={{ height: insets.bottom }} />}
        </NudgeScrollProvider>
      </KeyboardArea>
      {tabBar}
    </View>
    </SectionIndexProvider>
  );
}


const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle },
  flex: { flex: 1 },
  // Platz unter der schwebenden Leiste, wie TAB_BAR_SPACE in TabBar.tsx plus Home-Balken
  pageHead: { minHeight: page.head.minHeight, paddingTop: page.head.paddingTop, marginBottom: space[8], justifyContent: 'flex-end', paddingBottom: space[16], overflow: 'hidden' },
  // Unten frei, nur am rechten Rand angeschnitten (Daria, 2026-11-28)
  asideArt: { alignItems: 'center', paddingTop: space[24] },
  asideMotif: { transform: [{ rotate: '-10deg' }] },
  pageHeadMotif: { position: 'absolute', right: -36, bottom: space[16], transform: [{ rotate: '-10deg' }] },
  pageHeadCat: { position: 'absolute', right: -52, bottom: space[12], transform: [{ rotate: '-8deg' }] },
  pageHeadTitle: { ...text.pageTitle, color: color.text.primary },
  pageHeadRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space[8] },
  pageHeadShrink: { flexShrink: 1 },
  // Überschrift links, Element rechts in ihrer Höhe
  pageHeadAside: { flexDirection: 'row', alignItems: 'stretch', gap: space[16] },
  pageHeadAsideBelow: { gap: space[16] },
  pageHeadAfter: { justifyContent: 'center' },
  // Eingabefeld in der Schrift der Überschrift; die Linie darunter zeigt, dass jetzt geschrieben wird
  pageHeadInput: { padding: 0, marginBottom: -1, borderBottomWidth: 1, borderBottomColor: color.text.primary, outlineStyle: 'none' } as object,
  pageHeadTitleLong: { ...text.pageTitleLong },
  pageHeadTitleVeryLong: { ...text.pageTitleVeryLong },
  pageHeadNote: { ...text.label, color: color.text.secondary, marginTop: space[8] },
  // Ohne Bild im Kopf braucht er keine Höhe für das Bild, nur Luft über der Überschrift, wie der Kopf in Mono
  // Ab 1200 px steht die Überschrift auf Zeile 2 des Rasters (Daria, 2026-11-29: „Grid?“), mit ihren Kleinbuchstaben, wie der erste Eintrag der Seitenleiste
  // und der erste Text der rechten Spalte (Maria, 2026-12-21: „bei Text immer die Line-Height so setzen, dass die kleinen
  // Buchstaben die Höhe ausfüllen“). Den Raum darüber gibt die Kopfzeile ab (NavigationBar, `barWide`); kürzere Titelstufen gleichen hier den Unterschied aus.
  pageHeadNoArt: { minHeight: 0, paddingTop: 0 },
  pageHeadFixed: { marginHorizontal: 0, marginBottom: 0 },
  // Sehr lange Zeilen: Der Kater steht kleiner und bleibt erkennbar
  pageHeadCatSmall: { right: -36, bottom: space[16] },
  // Linie unter der festen Leiste, sobald Inhalt darunter liegt: Die Kante, an der Kopf und Inhalt verschwinden, ist sichtbar
  barLine: { height: 1, backgroundColor: 'transparent' },
  barLineOn: { backgroundColor: color.line.row },
  contentTabBar: { paddingBottom: 96 + space[24] },
  // Seitenrand kommt aus `usePageGutter()`
  content: {
    paddingTop: space[16],
    paddingBottom: space[24],
    gap: space[16],
  },
  // Beginnt die Seite mit dem Seitenkopf, bringt der seinen Abstand selbst mit
  contentUnderHead: { paddingTop: 0 },
}));

export { styles as subScreenStyles };

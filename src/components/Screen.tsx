import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, LayoutAnimation, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type ImageSourcePropType } from 'react-native';
import { BlurView } from 'expo-blur';
import { SlideMedia, slidePlayable } from './SlideMedia';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { themed, color, motion, page, radius, size, space, text, withAlpha, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { xHeightTop } from '@kiezcoins/ui/theme/fontMetrics';
import { appLook } from '@kiezcoins/ui/theme/look';
import { useAppDimensions, useDesktop, usePageGutter, useReachesEdge } from '@kiezcoins/ui/theme/layout';
import { useDesktopContentWidth } from '@kiezcoins/ui/components/desktopColumns';
import { ActionBar } from '@kiezcoins/ui/components/ActionBar';
import { EditButton } from './ActionMenu';
import { DesktopAside } from '@kiezcoins/ui/components/DesktopAside';
import { CrownIcon, type CatMood } from './icons/Brand';
import { KaterMessage } from './KaterMessage';
import { KeyboardArea } from '@kiezcoins/ui/components/Keyboard';
import { GlassIconButton } from '@kiezcoins/ui/components/Glass';
import { NavigationBar } from './NavigationBar';
import { Icon, type IconName } from '@kiezcoins/ui/components/icons/Icon';
import { KaterCircle } from './Content';
import { Text } from '@kiezcoins/ui/components/T';
import { unbreakablePieces, useWordFit } from '@kiezcoins/ui/components/WordFit';
import { NudgeScrollProvider, useNudgeScroll } from '@kiezcoins/ui/components/Nudge';
import { SectionIndexProvider } from '@kiezcoins/ui/components/SectionIndex';
import { PageSearchBar, type PageSearch } from './SearchField';
import { t } from '@kiezcoins/sprache/texts';
import type { PhotoText as PhotoTextValue, PlacedSticker } from '../data/types';
import { PhotoTextOverlay } from './PhotoText';
import { StickerOverlay } from './sticker/StickerLayer';
import { PhotoTag } from './PhotoTag';
import { PAPER_FRAME, PaperFrame, paperFrameOn } from './feed/GalleryFrame';
import { dragPan } from '@kiezcoins/ui/lib/dragPan';
import { useRegisterTitle } from '../lib/backLabel';
import { loadPhotoSize, savePhotoSize } from '../lib/photoSize';

type SubScreenProps = {
  title: string;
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
  /** Name des Wegs zurück neben dem Pfeil, z. B. „Zurück zu den anderen Gruppen“ */
  backLabel?: string;
  /** Suche in der Seite: Lupe im Kopf, das Feld fährt unter dem Seitentitel aus (z. B. „Dein Konto“) */
  search?: PageSearch;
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
 * Desktop ab 1200 px (ohne Illustration im Kopf): Abstand vom Beginn der Zeile 2 (`ROW_TWO`) bis zur Oberkante der Zeile
 * des Seitentitels. Negativ: Der Titel steht mit seinen Kleinbuchstaben auf Zeile 2 (Maria, 2026-12-21: „bei Text immer
 * die Line-Height so setzen, dass die kleinen Buchstaben die Höhe ausfüllen“). Seiten ohne `SubScreen` (Chats) setzen
 * ihren Titel damit auf dieselbe Höhe wie alle anderen.
 */
export const pageHeadDeskTop = (style: { fontFamily?: string; fontSize?: number; lineHeight?: number } = text.pageTitle) => -xHeightTop(style);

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
  const oneLine = desktop && title.length <= (page.head.illustration && !wideNav ? DESKTOP_TITLE_FIT.besideArt : DESKTOP_TITLE_FIT.full);
  const lines = oneLine || words.length <= 1 ? [title] : [words.slice(0, best).join(' '), words.slice(best).join(' ')];
  const longest = Math.max(...lines.map((l) => l.length));
  // Stufe nach Länge (Zeichen je Zeile), dann gemessen: Passt das längste Wort auch so nicht in die Breite, etwa bei
  // großer Systemschrift, wird der Titel eine Stufe kleiner (WordFit). Getrennt wird nur an Wortfugen (`translated`).
  const byLength = oneLine ? 0 : longest > page.head.titleFit.heading ? 2 : longest > page.head.titleFit.title ? 1 : 0;
  const ranks = [text.pageTitle, text.pageTitleLong, text.pageTitleVeryLong];
  const [afterWidth, setAfterWidth] = useState(0);
  const fit = useWordFit(unbreakablePieces(title, true), ranks, byLength, inset * 2 + (rename ? afterWidth + space[8] : 0));
  const rank = fit.rank;
  const long = rank >= 1;
  const veryLong = rank >= 2;
  // Daneben ist zu wenig Platz: Das Element steht unter der Überschrift
  const lineFit = useWordFit(lines, ranks, rank);
  const asideBelow = !!aside && fit.space > 0 && lineFit.widths[rank] !== undefined && fit.space - inset * 2 - lineFit.widths[rank] - space[16] < asideMinWidth;
  const titleStyle = [styles.pageHeadTitle, long && styles.pageHeadTitleLong, veryLong && styles.pageHeadTitleVeryLong];
  return (
    <View onLayout={fit.onSpace} style={[styles.pageHead, { paddingHorizontal: inset, marginHorizontal: -inset }, fixed && styles.pageHeadFixed, wideNav && [styles.pageHeadNoArt, { marginTop: -space[16] + xHeightTop(text.pageTitle) - xHeightTop(veryLong ? text.pageTitleVeryLong : long ? text.pageTitleLong : text.pageTitle) }]]}>
      {fit.probe}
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
          <Text translated style={[titleStyle, styles.pageHeadShrink]} accessibilityRole="header">
            {lines.join('\n')}
          </Text>
          <View onLayout={(e) => setAfterWidth(e.nativeEvent.layout.width)} style={[styles.pageHeadAfter, { height: (veryLong ? text.pageTitleVeryLong : long ? text.pageTitleLong : text.pageTitle).lineHeight }]}>
            <EditButton ink={color.text.primary} label={rename.label} onPress={() => setDraft(title)} />
          </View>
        </View>
      ) : aside ? (
        <View style={asideBelow ? styles.pageHeadAsideBelow : styles.pageHeadAside}>
          <Text translated style={[titleStyle, styles.pageHeadShrink]} accessibilityRole="header">
            {lines.join('\n')}
          </Text>
          {aside}
        </View>
      ) : (
        <Text translated style={titleStyle} accessibilityRole="header">
          {lines.join('\n')}
        </Text>
      )}
      {note ? <Text noTranslate style={styles.pageHeadNote}>{note}</Text> : null}
    </View>
  );
}

export function SubScreen({ title, subtitle, navigation, onLeadingPress, actions, children, header, trailing, tabBar, motif, rename, actionsStacked, backLabel, search }: SubScreenProps) {
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const { desktop: deskActions } = useDesktop();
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
      {header ?? <NavigationBar title="" variant={navigation} onLeadingPress={onLeadingPress} trailing={trailing} backLabel={backLabel ? t(backLabel) : undefined} tool={search ? <PageSearchBar search={search} onWideChange={setSearchWide} /> : undefined} toolWide={!!search && searchWide} />}
      <View style={[styles.barLine, scrolled && styles.barLineOn]} />
      <KeyboardArea style={styles.flex}>
        <NudgeScrollProvider value={nudgeScroll}>
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={[styles.content, { paddingHorizontal: gutter }, tabBar ? styles.contentTabBar : null]}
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

type ResultScreenProps = {
  mood?: CatMood;
  badge?: ReactNode;
  title: string;
  message: string;
  /** Kopfzeile „Zum Feed“ (Figma NavigationBar Variant=Feed). Fehlt sie, gibt es keine Kopfzeile. */
  onFeedPress?: () => void;
  /** Weitere Inhalte unter dem Text, z. B. Zahlungsdaten */
  children?: ReactNode;
  actions?: ReactNode;
};

/** Abschluss-Screens (`…/success`): Kater, Status, Titel und Text mittig, Buttons unten. */
export function ResultScreen({ mood = 'default', badge, title, message, onFeedPress, children, actions }: ResultScreenProps) {
  const insets = useSafeAreaInsets();
  // Desktop (Daria, 2026-11-30: „Aufbau Flex etc“): Kater, Text und Knöpfe als eine Säule oben unter der Kopfzeile,
  // wie „Erledigt“ in der Routine. Die Knöpfe stehen gleich breit untereinander unter dem Text statt unten am Fensterrand.
  const { desktop } = useDesktop();
  const inline = desktop && !!actions;
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {onFeedPress ? <NavigationBar variant="feed" onLeadingPress={onFeedPress} /> : null}
      <ScrollView style={styles.flex} contentContainerStyle={[styles.resultContent, children ? styles.resultTop : null, desktop && styles.resultDesk]}>
        {/* Dieselbe Komponente wie im leeren Feed, nur andere Argumente (Daria, 2026-11-09) */}
        <KaterMessage
          style={desktop ? null : styles.resultHead}
          mood={mood}
          badge={badge}
          title={title}
          body={message}
          action={inline ? <View style={styles.resultActions}>{actions}</View> : undefined}
        />
        {children ? <View style={styles.resultChildren}>{children}</View> : null}
      </ScrollView>
      {actions && !inline ? <ActionBar>{actions}</ActionBar> : <View style={{ height: insets.bottom }} />}
    </View>
  );
}

type HeroScreenProps = {
  /** Fehlt bei Posts nur mit Text: Dann steht `hero` an der Stelle des Fotos */
  image?: ImageSourcePropType;
  /** Statt des Fotos, z. B. die Blätter eines Posts nur mit Text (Daria, 07.11.2026) */
  hero?: ReactNode;
  /** Weitere Fotos: Mit mehr als einem Foto lässt sich das Foto seitlich wischen. */
  moreImages?: ImageSourcePropType[];
  imageLabel?: string;
  /**
   * Marke je Foto in der Reihenfolge der Fotos, z. B. „Vorher“ und „Nachher“ (PhotoTag). Oben links wie im Feed
   * (Daria, 2026-11-30: „Hier fehlt eine Kennzeichnung von Davor / Danach“).
   */
  imageTags?: (string | undefined)[];
  /** Ohne: kein Zurück-Knopf, z. B. in der Vorschau beim Erstellen (dort zurück über „Bearbeiten“) */
  onBackPress?: () => void;
  onSharePress?: () => void;
  /** Buttons für die ActionBar */
  actions?: ReactNode;
  /** Kleines Element über dem Foto unten links, z. B. das Etikett der Operation */
  imageOverlay?: ReactNode;
  /** Nur Bild: Text auf dem ersten Foto (Daria, 29.10.2026) */
  photoText?: PhotoTextValue;
  /** Nur Bild: eigene Sticker auf dem ersten Foto (Maria Arkadieff, 2026-12-10) */
  stickers?: PlacedSticker[];
  /** Bildunterschrift je Foto in der Reihenfolge der Fotos; wechselt beim Blättern mit (2026-12-23) */
  captions?: (string | undefined)[];
  /** Immer sichtbar: Status, Titel, Kennzahlen */
  summary: ReactNode;
  /** Details, die sich einklappen lassen */
  children: ReactNode;
  /** Am Desktop unter Foto und Text über die ganze Breite des Blocks, am Handy nach den Details: die Kommentare */
  below?: ReactNode;
  /** Beim Öffnen ans Ende scrollen, z. B. zu den Kommentaren */
  scrollToEndOnOpen?: boolean;
  /** Im Browser von rechts hereingleiten wie ein Overlay (iOS und Android machen das von selbst) */
  slideIn?: boolean;
};

/**
 * Upgrade „Nachtschicht“: Detailseite mit Foto über die volle Breite, runden Knöpfen darauf und einem Blatt,
 * das über das Foto geschoben ist. Darunter wie SubScreen die ActionBar.
 */
export function HeroScreen({
  image,
  hero,
  moreImages,
  imageLabel,
  imageTags,
  onBackPress,
  onSharePress,
  actions,
  imageOverlay,
  photoText,
  stickers,
  captions,
  summary,
  children: details,
  below,
  scrollToEndOnOpen,
  slideIn,
}: HeroScreenProps) {
  const children = (
    <>
      {details}
      {below}
    </>
  );
  const insets = useSafeAreaInsets();
  const { height, width } = useAppDimensions();
  const { twoPane: desktop } = useDesktop();
  useDesktopContentWidth(desktop ? HERO_DESKTOP_WIDTH : undefined);
  const images = image ? [image, ...(moreImages ?? [])] : [];
  const [page, setPage] = useState(0);
  // Eingeklappt: Das Foto bekommt den Platz, das Blatt zeigt nur noch die Zusammenfassung.
  // So startet die Detailansicht (Daria, 22.10.2026). Mit Sprung zu den Kommentaren startet sie ausgeklappt.
  const [collapsed, setCollapsed] = useState(!scrollToEndOnOpen);
  // Eingeklappt füllt das Foto den ganzen Bildschirm. Das Blatt liegt als Glas unten darüber.
  const [viewportHeight, setViewportHeight] = useState(0);
  const [headHeight, setHeadHeight] = useState(0);
  // Ausgeklappt: Foto füllt gut die Hälfte des Bildschirms, das Blatt beginnt darunter (Daria, 21.10.2026)
  const heroHeight = collapsed ? viewportHeight || height : Math.max(HERO_HEIGHT + insets.top, Math.round(height * HERO_SHARE));
  // Ohne Knopfleiste läuft das Foto bis ganz nach unten; das Blatt hält Abstand zum Home-Balken (Daria, 2026-11-07)
  const homeInset = actions ? 0 : insets.bottom;
  const glassOffset = collapsed && headHeight ? { marginTop: -(headHeight + SHEET_PADDING + homeInset) } : undefined;
  const collapsedRef = useRef(collapsed);
  collapsedRef.current = collapsed;
  const setCollapsedAnimated = (next: boolean) => {
    if (next === collapsedRef.current) return;
    // Ausklappen zeigt die Bedienelemente immer wieder
    if (!next) showChrome(true);
    // Bewegung „Schranke“ (tokens.ts, motion): federnd statt linear
    LayoutAnimation.configureNext({
      duration: motion.barrier.duration,
      update: { type: LayoutAnimation.Types.spring, springDamping: 0.55 },
    });
    setCollapsed(next);
  };
  const toggle = () => setCollapsedAnimated(!collapsedRef.current);
  // Vollbild: Tippen aufs Foto blendet Knöpfe, Blatt und Leiste aus, nochmal Tippen zeigt sie wieder (Daria, 06.11.2026)
  const [chromeHidden, setChromeHidden] = useState(false);
  const chrome = useRef(new Animated.Value(1)).current;
  const showChrome = (show: boolean) => {
    setChromeHidden(!show);
    Animated.timing(chrome, { toValue: show ? 1 : 0, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  };
  // Eingeklappt blendet ein Tipp aufs Foto alles aus oder wieder ein, ausgeklappt klappt er die Details zu
  // Video im Slide (2026-12-22): Der erste Tipp auf ein Standbild mit Video spielt es ab, statt die Ansicht zu ändern
  const [playRequest, setPlayRequest] = useState(0);
  const [videoPlaying, setVideoPlaying] = useState(false);
  // Wer weiterblättert, lässt das Video zurück (SlideMedia hält es an)
  useEffect(() => setVideoPlaying(false), [page]);
  const videoWaiting = !hero && slidePlayable(images[page]) && !videoPlaying;
  const onPhotoPress = () => {
    if (videoWaiting) return setPlayRequest((n) => n + 1);
    if (!collapsedRef.current) return setCollapsedAnimated(true);
    // Die Leiste unten verschwindet ganz, damit das Foto bis zum Rand reicht
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    showChrome(chromeHidden);
  };
  const chromeStyle = { opacity: chrome };
  // Marke auf dem Foto: an der linken Kante der Knöpfe, mit 12 Abstand darunter
  const tagAt = { top: insets.top + space[8] + HERO_BUTTON + space[12], left: space[16] };
  const tagFor = (i: number) => (!hero && imageTags?.[i] ? <PhotoTag label={imageTags[i]!} style={tagAt} /> : null);
  const chromeTouch = chromeHidden ? 'none' : 'box-none';
  const setRef = useRef(setCollapsedAnimated);
  setRef.current = setCollapsedAnimated;

  // Wischen: oben angekommen nach unten ziehen klappt die Details zu, nach oben ziehen klappt sie auf.
  // Das Blatt folgt dabei leicht dem Finger und federt zurück.
  const scrollY = useRef(0);
  const scrollRef = useRef<ScrollView>(null);
  // Felder wie das Kommentarfeld können sich ins Bild scrollen (Nudge.tsx)
  const heroNudge = useNudgeScroll(scrollRef);
  const scrolledToEnd = useRef(false);
  // Im Browser liegt die Seite wie ein Blatt über dem Feed (presentation in _layout.tsx)
  const overlay = !!slideIn && Platform.OS === 'web';
  // 0 = Seite liegt ganz da, 1 = ganz nach rechts weggeschoben
  const slide = useRef(new Animated.Value(overlay ? 1 : 0)).current;
  useEffect(() => {
    if (!overlay) return;
    Animated.timing(slide, { toValue: 0, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [slide, overlay]);
  const widthRef = useRef(width);
  widthRef.current = width;
  const backRef = useRef(onBackPress);
  backRef.current = onBackPress;
  // Seite nach rechts hinausgleiten lassen, danach zurück zum Feed
  const leave = () => {
    const back = backRef.current;
    if (!back) return;
    Animated.timing(slide, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(
      ({ finished }) => finished && back(),
    );
  };
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  // Nach rechts wischen schiebt die Seite mit dem Finger weg, darunter erscheint der Feed. Zurückwischen bricht ab
  // (Daria, 07.11.2026). Nur im Browser: In der App liegt der Feed nicht darunter, iOS hat dort das eigene Wischen.
  const back = useMemo(
    () =>
      dragPan({
        onMoveShouldSetPanResponderCapture: (e, g) =>
          g.dx > 14 && g.dx > Math.abs(g.dy) * 2 && !inScrolledRow(e.nativeEvent.target as unknown),
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, g) => slide.setValue(Math.max(0, g.dx) / (widthRef.current || 1)),
        onPanResponderRelease: (_, g) => {
          if (g.dx > (widthRef.current || 1) * 0.35 || (g.vx > 0.5 && g.dx > 40)) leaveRef.current();
          else Animated.spring(slide, { toValue: 0, useNativeDriver: true, ...motion.barrierSpring }).start();
        },
        onPanResponderTerminate: () =>
          Animated.spring(slide, { toValue: 0, useNativeDriver: true, ...motion.barrierSpring }).start(),
      }),
    [slide],
  );
  const drag = useRef(new Animated.Value(0)).current;
  const pan = useMemo(
    () =>
      dragPan({
        onMoveShouldSetPanResponderCapture: (_, g) => {
          if (Math.abs(g.dy) < 14 || Math.abs(g.dy) < Math.abs(g.dx) * 2) return false;
          return collapsedRef.current ? g.dy < 0 : g.dy > 0 && scrollY.current <= 0;
        },
        onPanResponderMove: (_, g) => drag.setValue(g.dy * 0.35),
        onPanResponderRelease: (_, g) => {
          if (g.dy > SWIPE || g.vy > 0.6) setRef.current(true);
          else if (g.dy < -SWIPE || g.vy < -0.6) setRef.current(false);
          Animated.spring(drag, { toValue: 0, useNativeDriver: true, ...motion.barrierSpring }).start();
        },
        onPanResponderTerminate: () =>
          Animated.spring(drag, { toValue: 0, useNativeDriver: true, ...motion.barrierSpring }).start(),
      }),
    [drag],
  );
  // Desktop (Daria, 2026-11-28): Foto links als hohe Karte, rechts daneben Text, Kommentare und Knöpfe
  if (desktop) {
    return (
      <HeroDesktop
        images={images}
        hero={hero}
        imageLabel={imageLabel}
        imageTags={hero ? undefined : imageTags}
        photoText={photoText}
        stickers={stickers}
        captions={hero ? undefined : captions}
        imageOverlay={imageOverlay}
        onBackPress={onBackPress}
        onSharePress={onSharePress}
        summary={summary}
        actions={actions}
        scrollToEndOnOpen={scrollToEndOnOpen}
        below={below}
      >
        {details}
      </HeroDesktop>
    );
  }
  return (
    <View style={styles.flex}>
    {overlay ? (
      // Der Feed darunter wird beim Wegwischen heller
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.underDim, { opacity: slide.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }) }]}
      />
    ) : null}
    <Animated.View
      {...(overlay && onBackPress ? back.panHandlers : null)}
      style={[
        styles.screen,
        overlay && styles.screenEdge,
        { transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [0, width] }) }] },
      ]}
    >
      <KeyboardArea style={styles.flex}>
        <NudgeScrollProvider value={heroNudge}>
        <ScrollView
          ref={scrollRef}
          onContentSizeChange={() => {
            if (!scrollToEndOnOpen || scrolledToEnd.current) return;
            scrolledToEnd.current = true;
            setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 350);
          }}
          style={styles.flex}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          scrollEventThrottle={16}
          onScroll={(e) => {
            scrollY.current = e.nativeEvent.contentOffset.y;
            heroNudge.onScroll(e.nativeEvent.contentOffset.y);
          }}
          onLayout={(e) => setViewportHeight(e.nativeEvent.layout.height)}
        >
          <Animated.View {...pan.panHandlers} style={{ transform: [{ translateY: drag }] }}>
          {/* Tippen aufs Foto: im Vollbild Bedienelemente aus- und einblenden, sonst Details zuklappen */}
          <Pressable
            onPress={onPhotoPress}
            accessibilityRole="button"
            accessibilityLabel={videoWaiting ? t('Video abspielen') : collapsed ? (chromeHidden ? t('Bedienelemente einblenden') : t('Bedienelemente ausblenden')) : t('Foto groß ansehen')}
            style={[styles.hero, { height: heroHeight }]}
          >
            {hero ? (
              <View style={[StyleSheet.absoluteFill, styles.heroCustom]}>{hero}</View>
            ) : images.length > 1 ? (
              <>
                <ScrollView
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  style={StyleSheet.absoluteFill}
                  scrollEventThrottle={32}
                  onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
                >
                  {images.map((source, i) => (
                    <View key={i} style={{ width, height: heroHeight }}>
                      <SlideMedia
                        source={source}
                        contentFit="cover"
                        active={i === page}
                        bare
                        playRequest={i === page ? playRequest : undefined}
                        onPlaying={i === page ? setVideoPlaying : undefined}
                        accessibilityLabel={t('{imageLabel}, {i} von {images}', { imageLabel: imageLabel ?? t('Foto'), i: i + 1, images: images.length })}
                      />
                      {i === 0 ? <StickerOverlay stickers={stickers} /> : null}
                      {i === 0 && photoText ? (
                        <View style={styles.heroText} pointerEvents="none">
                          <PhotoTextOverlay value={photoText} size="hero" />
                        </View>
                      ) : null}
                      {tagFor(i)}
                    </View>
                  ))}
                </ScrollView>
                <Animated.View style={[styles.dots, chromeStyle]} pointerEvents="none">
                  {images.map((_, i) => (
                    <View key={i} style={[styles.dot, i === page && styles.dotActive]} />
                  ))}
                </Animated.View>
              </>
            ) : (
              <SlideMedia source={image} contentFit="cover" accessibilityLabel={imageLabel} bare playRequest={playRequest} onPlaying={setVideoPlaying} />
            )}
            {images.length === 1 ? tagFor(0) : null}
            {images.length === 1 ? <StickerOverlay stickers={stickers} /> : null}
            {images.length === 1 && photoText ? (
              <View style={styles.heroText} pointerEvents="none">
                <PhotoTextOverlay value={photoText} size="hero" />
              </View>
            ) : null}
            {imageOverlay ? (
              <Animated.View style={[styles.heroOverlay, chromeStyle]} pointerEvents={chromeTouch}>
                {imageOverlay}
              </Animated.View>
            ) : null}
          </Pressable>
          <Animated.View style={[styles.sheet, homeInset ? { paddingBottom: space[16] + homeInset } : null, collapsed && styles.sheetGlass, glassOffset, chromeStyle]} pointerEvents={chromeTouch}>
            {collapsed ? (
              <BlurView intensity={40} tint={appLook.scheme} style={StyleSheet.absoluteFill} />
            ) : null}
            {/* Über den Details, damit ein aufgeklapptes Menü (z. B. drei Punkte) nicht von ihnen überdeckt wird */}
            <View style={[styles.sheetHead, styles.sheetHeadAbove]} onLayout={(e) => setHeadHeight(e.nativeEvent.layout.height)}>
            <Pressable
              onPress={toggle}
              accessibilityRole="button"
              accessibilityLabel={collapsed ? t('Details ausklappen') : t('Details einklappen')}
              accessibilityState={{ expanded: !collapsed }}
              hitSlop={{ top: 12, bottom: 4 }}
              style={styles.grabberArea}
            >
              <View style={styles.grabber} />
            </Pressable>
            {/* Bildunterschrift direkt unter dem Foto, über Titel und Text des Posts; wechselt beim Wischen (2026-12-23) */}
            {captions?.[page] && !hero ? (
              <Text noTranslate selectable style={styles.sheetCaption}>
                {captions[page]}
              </Text>
            ) : null}
            {/* Eingeklappt klappt Tippen auf die Zusammenfassung die Details auf */}
            <Pressable
              onPress={toggle}
              disabled={!collapsed}
              accessibilityLabel={collapsed ? t('Details ausklappen') : undefined}
              style={styles.sheetHead}
            >
              {summary}
            </Pressable>
            </View>
            {collapsed ? null : children}
          </Animated.View>
          </Animated.View>
        </ScrollView>
        {chromeHidden || !actions ? null : <ActionBar>{actions}</ActionBar>}
        </NudgeScrollProvider>
      </KeyboardArea>
      <Animated.View style={[styles.heroButtons, { top: insets.top + space[8] }, chromeStyle]} pointerEvents={chromeTouch}>
        {onBackPress ? <GlassIconButton icon="chevron-left" accessibilityLabel={t('Zurück')} onPress={overlay ? leave : onBackPress} /> : <View />}
        {onSharePress ? <GlassIconButton icon="send" accessibilityLabel={t('Teilen')} onPress={onSharePress} /> : null}
      </Animated.View>
      {/* Auf dem iPhone steuert die Seite die Statusleiste (`UIViewControllerBasedStatusBarAppearance`, _layout.tsx) */}
      {chromeHidden && Platform.OS !== 'ios' ? <StatusBar hidden animated /> : null}
    </Animated.View>
    </View>
  );
}

/** Desktop: Breite der Detailseite, Foto und Spalte daneben */
const HERO_DESKTOP_WIDTH = 1400;
/** Grundbreite der Spalte neben dem Foto. Sie reicht bis zur rechten Linie des Rasters. */
const HERO_DESKTOP_PANEL = 360;
/**
 * So schmal darf die Spalte neben dem Foto werden, bevor der Text unter das Foto bricht (Maria, 2026-12-23: „nach
 * Flex-Prinzipien kann der rechte Teil ein wenig schrumpfen oder wachsen, bis der Container wrapped“). 280 trägt noch
 * etwa 40 Zeichen je Zeile und die Kopfzeile des Posts in einer Zeile, so klein wie das kleinste Foto.
 */
const HERO_DESKTOP_PANEL_MIN = 280;
/** Oben und unten frei: die Linie von Zeile 1 des Desktop-Rasters */
const HERO_DESKTOP_EDGE = space[24] + space[4];
/** Fuge zwischen Foto und Spalte, wie überall im Raster */
const HERO_DESKTOP_GAP = space[48];
/** Kleinste Höhe des Fotos am Regler */
const HERO_DESKTOP_SMALLEST = 280;
/** Zeile mit Schließen, Regler und Teilen samt Abstand darunter */
const HERO_DESKTOP_BAR = space[48] + space[8];
/** Leerer Rand des Teilen-Knopfs rechts vom Zeichen: um ihn rückt der Knopf nach außen */
const HERO_DESKTOP_SHARE_INSET = 9.5;
/** Über dem großen Foto: Platz für Teilen rechts neben dem Regler */
const HERO_DESKTOP_SHARE_SLOT = space[16] + space[48] - HERO_DESKTOP_SHARE_INSET;
/** Seitenverhältnis der Fotokarte, wie die Posts im Feed (4:5) */
const HERO_DESKTOP_RATIO = 4 / 5;
/** Untereinander: Text höchstens so breit, damit die Zeilen lesbar bleiben */
const HERO_DESKTOP_STACK_TEXT = 520;
/** Blätterknöpfe unter dem Foto */
const GALLERY_ARROW = size.touchTarget;
/** Schmalstes und breitestes Format der Fotokarte; was darüber hinausgeht, bekommt Ränder */
const HERO_DESKTOP_RATIO_MIN = 9 / 16;
const HERO_DESKTOP_RATIO_MAX = 2;

/** Abzug um die Fotokarte, wenn der Look ihn hat */
function Frame({ on, children }: { on: boolean; children: ReactNode }) {
  return on ? <PaperFrame>{children}</PaperFrame> : <>{children}</>;
}

/**
 * Detailseite am Desktop (Daria, 2026-11-28): Das Foto steht links als hohe Karte im Format der Posts, rechts daneben
 * steht alles, was am Handy im Blatt liegt, immer aufgeklappt. Pfeile unter dem Foto und Pfeiltasten blättern durch
 * mehrere Fotos, Escape schließt. Wird das Foto über dem Text deutlich größer, steht es dort (Maria, 2026-12-22).
 */
function HeroDesktop({
  images,
  hero,
  imageLabel,
  imageTags,
  photoText,
  stickers,
  captions,
  imageOverlay,
  onBackPress,
  onSharePress,
  summary,
  actions,
  scrollToEndOnOpen,
  below,
  children,
}: {
  below?: ReactNode;
  images: ImageSourcePropType[];
  hero?: ReactNode;
  imageLabel?: string;
  imageTags?: (string | undefined)[];
  photoText?: PhotoTextValue;
  stickers?: PlacedSticker[];
  captions?: (string | undefined)[];
  imageOverlay?: ReactNode;
  onBackPress?: () => void;
  onSharePress?: () => void;
  summary: ReactNode;
  actions?: ReactNode;
  scrollToEndOnOpen?: boolean;
  children: ReactNode;
}) {
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const [page, setPage] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const nudge = useNudgeScroll(scrollRef);
  const scrolledToEnd = useRef(false);
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [fade]);
  const { height: windowHeight } = useAppDimensions();
  // Weißer Rahmen wie im Feed, ohne Antwort aufs Zeigen (Daria, 2026-12-01). Abzug samt Rand nimmt den Platz der Karte ein.
  const framed = paperFrameOn();
  const edge = framed ? 2 * PAPER_FRAME : 0;
  const count = images.length;
  // Blättern unter dem Foto statt darauf (Maria, 2026-12-22: „Der Pfeil ist mitten im Bild“). Die Zeile nimmt unten Platz weg.
  const navBelow = count > 1 && !hero;
  // Bildunterschrift darunter: Platz für zwei Zeilen, damit sie ohne Scrollen im Fenster steht
  const captionHeight = !hero && captions?.some((c) => c?.trim()) ? space[12] + 2 * text.bodySm.lineHeight : 0;
  const navHeight = (navBelow ? space[16] + GALLERY_ARROW : 0) + captionHeight;
  // Ganzes Foto statt Ausschnitt (Maria, 2026-12-22): Die Karte nimmt das Format des ersten Fotos an, zwischen 9:16 und 2:1
  const [natural, setNatural] = useState<number>();
  const ratio = natural && !hero ? Math.min(HERO_DESKTOP_RATIO_MAX, Math.max(HERO_DESKTOP_RATIO_MIN, natural)) : HERO_DESKTOP_RATIO;
  // Bildgröße selbst steuern (Maria, 2026-12-23): Der Regler führt die Höhe des Fotos von klein bis so groß, wie es in
  // Breite und Fenster passt. Ohne Eingriff steht er dort, wo das Foto heute neben dem Text steht.
  const inner = Math.max(0, stage.width - space[16] - HERO_DESKTOP_GAP);
  const fitHeight = (width: number, height: number) => Math.max(0, Math.min(height, (width - edge) / ratio + edge) - edge);
  // Unter der Zeile mit Schließen, Regler und Teilen; unten bleibt die Linie von Zeile 1 frei
  const tall = windowHeight - 2 * HERO_DESKTOP_EDGE - HERO_DESKTOP_BAR - navHeight;
  const sideHeight = fitHeight(inner - HERO_DESKTOP_GAP - HERO_DESKTOP_PANEL, tall);
  const largest = fitHeight(inner, tall);
  const smallest = Math.min(HERO_DESKTOP_SMALLEST, sideHeight);
  // Gewählte Größe gilt für alle Posts und bleibt auf dem Gerät (src/lib/photoSize.ts)
  const [picked, setPickedState] = useState<number>();
  useEffect(() => {
    let live = true;
    void loadPhotoSize().then((saved) => {
      if (live && saved !== undefined) setPickedState((now) => now ?? saved);
    });
    return () => {
      live = false;
    };
  }, []);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const setPicked = (next: number) => {
    setPickedState(next);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => savePhotoSize(next), 300);
  };
  const startValue = largest > smallest ? (sideHeight - smallest) / (largest - smallest) : 0;
  // Text-Blätter (hero) und Posts ohne Foto haben keinen Regler, dort gilt immer die Startgröße
  const value = !hero && count ? (picked ?? startValue) : startValue;
  const cardHeight = smallest + value * (largest - smallest);
  const cardWidth = cardHeight * ratio;
  // Text daneben wie flex-row wrap: Die Spalte wächst bis 520 und schrumpft bis 280, erst darunter bricht sie unter das
  // Foto. Ohne Eingriff hat sie ihre Grundbreite 360. Kommentare stehen immer unter beidem.
  const textRoom = inner - cardWidth - edge - HERO_DESKTOP_GAP;
  const stacked = stage.width > 0 && textRoom < HERO_DESKTOP_PANEL_MIN - 0.5;
  const textWidth = stacked ? Math.min(Math.max(cardWidth + edge, HERO_DESKTOP_PANEL), HERO_DESKTOP_STACK_TEXT) : Math.min(textRoom, HERO_DESKTOP_STACK_TEXT);
  // Steht der Text unter dem Foto, klebt der Block nicht am linken Rand: Ein Drittel des freien Platzes liegt links, zwei
  // Drittel rechts (Maria, 2026-12-23: „nicht komplett zentral aber mind 33% links und 66% rechts“)
  // Der Block gleitet weich an seinen Platz (Maria, 2026-12-23: „Bitte weich“). Beim Ziehen rückt er nur nach links und
  // nie weiter nach rechts, damit nichts über den Rand läuft und der Regler beim Zeiger bleibt; nach dem Loslassen
  // gleitet er an seinen Platz.
  const stackedText = Math.min(Math.max(cardWidth + edge, HERO_DESKTOP_PANEL), HERO_DESKTOP_STACK_TEXT);
  const lead = stacked ? Math.max(0, inner - Math.max(cardWidth + edge, stackedText)) / 3 : 0;
  const [dragging, setDragging] = useState(false);
  const leadShift = useRef(new Animated.Value(lead)).current;
  const shown = useRef(lead);
  const wasDragging = useRef(false);
  useEffect(() => {
    const released = wasDragging.current && !dragging;
    wasDragging.current = dragging;
    if (stage.width <= 0) return;
    const from = shown.current;
    // Beim Ziehen nur nach links
    const to = dragging ? Math.min(from, lead) : lead;
    if (Math.abs(to - from) < 0.5) return;
    shown.current = to;
    // Gleiten nur am Regler: beim Umbruch während des Ziehens und nach dem Loslassen. Kleine Schritte beim Ziehen,
    // Öffnen und Fenstergröße folgen sofort.
    const glide = dragging ? from - to >= space[8] : released;
    if (!glide) leadShift.setValue(to);
    else Animated.timing(leadShift, { toValue: to, duration: 320, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start();
  }, [dragging, lead, leadShift, stage.width]);
  const go = (next: number) => setPage(Math.max(0, Math.min(count - 1, next)));
  const pageRef = useRef(page);
  pageRef.current = page;
  const backRef = useRef(onBackPress);
  backRef.current = onBackPress;
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      // In Feldern, z. B. im Kommentar, gehören die Tasten dem Text
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (e.key === 'Escape') backRef.current?.();
      else if (e.key === 'ArrowRight') go(pageRef.current + 1);
      else if (e.key === 'ArrowLeft') go(pageRef.current - 1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // `go` liest nur `count`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);
  const photo =
    cardHeight > 0 ? (
      <View style={{ width: cardWidth + edge }}>
        <Frame on={framed}>
          <View style={[styles.desktopCard, framed && styles.desktopCardFramed, { width: cardWidth, height: cardHeight }]}>
            {hero ? (
              <View style={[StyleSheet.absoluteFill, styles.heroCustom]}>{hero}</View>
            ) : count ? (
              <SlideMedia
                key={page}
                source={images[page]}
                contentFit="contain"
                onLoad={page === 0 ? (e) => setNatural(e.source.width / e.source.height) : undefined}
                accessibilityLabel={count > 1 ? t('{imageLabel}, {i} von {images}', { imageLabel: imageLabel ?? t('Foto'), i: page + 1, images: count }) : imageLabel}
              />
            ) : null}
            {!hero && page === 0 ? <StickerOverlay stickers={stickers} /> : null}
            {!hero && page === 0 && photoText ? (
              <View style={StyleSheet.absoluteFill} pointerEvents="none">
                <PhotoTextOverlay value={photoText} size="hero" />
              </View>
            ) : null}
            {imageTags?.[page] ? <PhotoTag label={imageTags[page]!} style={styles.desktopTag} /> : null}
            {imageOverlay ? <View style={styles.desktopOverlay}>{imageOverlay}</View> : null}
          </View>
        </Frame>
        {navBelow ? (
          <View style={styles.galleryNav}>
            <View style={!page && styles.galleryOff} pointerEvents={page ? 'auto' : 'none'}>
              <GlassIconButton diameter={GALLERY_ARROW} icon="chevron-left" accessibilityLabel={t('Voriges Foto')} onPress={() => go(page - 1)} />
            </View>
            <View style={styles.galleryDots} pointerEvents="none">
              {images.map((_, i) => (
                <View key={i} style={[styles.dot, styles.galleryDot, i === page && styles.dotActive]} />
              ))}
            </View>
            <View style={page === count - 1 && styles.galleryOff} pointerEvents={page < count - 1 ? 'auto' : 'none'}>
              <GlassIconButton diameter={GALLERY_ARROW} icon="chevron-right" accessibilityLabel={t('Nächstes Foto')} onPress={() => go(page + 1)} />
            </View>
          </View>
        ) : null}
        {/* Bildunterschrift unter Pfeilen und Punkten, wechselt mit dem Foto (2026-12-23) */}
        {captions?.[page] ? (
          <Text noTranslate selectable style={styles.galleryCaption}>
            {captions[page]}
          </Text>
        ) : null}
      </View>
    ) : null;
  const bar = (
    // Zeile so breit wie Foto und Text zusammen: Teilen steht rechts an der Kante des Posts, nicht an der Rasterlinie
    <View style={[styles.desktopBar, { width: stacked ? cardWidth + edge : cardWidth + edge + HERO_DESKTOP_GAP + textWidth }]}>
      {/* Regler direkt neben Schließen: Er bleibt an seinem Platz, auch wenn der Text beim Ziehen unter das Foto wechselt */}
      {/* X links bündig mit dem Foto, Regler rechts bündig mit ihm (Maria, 2026-12-23): Die Zeile ist so breit wie das Foto */}
      <View style={[styles.barStart, { width: cardWidth + edge - (stacked && onSharePress ? HERO_DESKTOP_SHARE_SLOT : 0) }]}>
        {onBackPress ? (
          <View style={styles.barClose}>
            <GlassIconButton diameter={space[48]} icon="close" accessibilityLabel={t('Schließen')} onPress={onBackPress} />
          </View>
        ) : null}
        {!hero && count ? <PhotoSizeSlider value={value} grow={ratio * (largest - smallest)} onChange={setPicked} onDrag={setDragging} /> : null}
      </View>
      {/* Teilen rechts bündig mit dem Post: neben dem Text an dessen Kante, über dem großen Foto an der Kante des Fotos */}
      {onSharePress ? (
        <View style={styles.barShare}>
          <GlassIconButton diameter={space[48]} icon="send" accessibilityLabel={t('Teilen')} onPress={onSharePress} />
        </View>
      ) : <View />}
    </View>
  );
  const sheet = (
    <>
      <View style={styles.sheetHeadAbove}>{summary}</View>
      {children}
    </>
  );
  // Knöpfe wie bisher: neben dem Foto unten in der Textspalte (Unterkante auf der Unterkante des Fotos), beim Foto
  // über dem Text fest am unteren Rand
  const actionBar = actions ? <ActionBar>{actions}</ActionBar> : null;
  return (
    <Animated.View
      style={[styles.desktopStacked, { opacity: fade }]}
      onLayout={(e) => setStage({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
    >
      <KeyboardArea style={styles.flex}>
        <NudgeScrollProvider value={nudge}>
          <ScrollView
            ref={scrollRef}
            style={styles.flex}
            contentContainerStyle={styles.stackedContent}
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={16}
            onScroll={(e) => nudge.onScroll(e.nativeEvent.contentOffset.y)}
            onContentSizeChange={() => {
              if (!scrollToEndOnOpen || scrolledToEnd.current) return;
              scrolledToEnd.current = true;
              setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 350);
            }}
          >
            <Animated.View style={{ marginLeft: leadShift }}>
              {bar}
              {stacked ? (
                <>
                  {photo}
                  <View style={[styles.stackedSheet, { width: textWidth }]}>{sheet}</View>
                </>
              ) : (
                <View style={styles.besideRow}>
                  <View style={styles.besidePhoto}>{photo}</View>
                  <View style={[styles.besideText, { width: textWidth, minHeight: cardHeight + edge }]}>
                    {sheet}
                    {actionBar ? <View style={styles.besideActions}>{actionBar}</View> : null}
                  </View>
                </View>
              )}
              {/* Kommentare unter Foto und Text, links bündig mit der Beschreibung (Maria, 2026-12-23) */}
              {below ? (
                <View style={[styles.belowBlock, { width: textWidth, marginLeft: stacked ? 0 : cardWidth + edge + HERO_DESKTOP_GAP }]}>
                  {/* Sehr dünne graue Linie, so breit wie die Beschreibung (Maria, 2026-12-23) */}
                  <View style={styles.belowLine} />
                  {below}
                </View>
              ) : null}
            </Animated.View>
          </ScrollView>
          {stacked && actionBar ? <Animated.View style={[styles.desktopActions, { width: textWidth + 2 * space[16], marginLeft: leadShift }]}>{actionBar}</Animated.View> : null}
        </NudgeScrollProvider>
      </KeyboardArea>
    </Animated.View>
  );
}

/**
 * Regler für die Bildgröße, nach dem Regler der Schriftgröße in den Text-Blättern (SizeSlider), ohne Zeichen an den
 * Enden (Maria, 2026-12-23): Der wachsende Knopf zeigt die Größe. Ziehen oder Tippen auf die Leiste stellt ein. Die Leiste endet an der
 * rechten Kante des Fotos und wächst mit ihm (`grow`: so viel breiter wird sie von 0 bis 1). Damit der Knopf beim Ziehen
 * unter dem Zeiger bleibt, rechnet der Regler den Wert aus der Lage des Zeigers samt diesem Wachsen zurück.
 */
function PhotoSizeSlider({
  value,
  grow,
  onChange,
  onDrag,
}: {
  value: number;
  grow: number;
  onChange: (value: number) => void;
  /** Ziehen beginnt (true) oder endet (false) */
  onDrag?: (dragging: boolean) => void;
}) {
  const [trackW, setTrackW] = useState(0);
  const trackLeft = useRef(0);
  const trackRef = useRef<View>(null);
  // Browser: Die Leiste kann beim Ziehen nach links mitwandern (Block unter dem Foto), darum ihre Lage bei jeder Bewegung lesen
  const readLeft = () => {
    const node = trackRef.current as unknown as { getBoundingClientRect?: () => { left: number } } | null;
    if (Platform.OS === 'web' && node?.getBoundingClientRect) trackLeft.current = node.getBoundingClientRect().left;
  };
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  // Knopf wächst mit dem Wert (Maria, 2026-12-23: „Knobel wird größer, wenn man ihn nach rechts rückt“)
  const KNOB_MIN = 10;
  const KNOB_MAX = 18;
  const knob = KNOB_MIN + value * (KNOB_MAX - KNOB_MIN);
  // Linie von Kante zu Kante: Ganz links steht der Punkt mit seinem Rand am Anfang, ganz rechts am Ende der Linie
  const center = knob / 2 + value * Math.max(0, trackW - knob);
  const valueAt = (pageX: number) => {
    // Mitte des Punkts c = k/2 + v·(T − k) mit k = KNOB_MIN + v·dk und T = T0 + v·grow (T0: Breite der Leiste bei 0)
    const dk = KNOB_MAX - KNOB_MIN;
    const c = pageX - trackLeft.current;
    const qa = grow - dk;
    const qb = trackW - value * grow - KNOB_MIN + dk / 2;
    const qc = KNOB_MIN / 2 - c;
    if (Math.abs(qa) < 0.01) return clamp(qb > 0 ? -qc / qb : 0);
    return clamp((-qb + Math.sqrt(Math.max(0, qb * qb - 4 * qa * qc))) / (2 * qa));
  };
  return (
    <View style={styles.sizeRow}>
      <View
        ref={trackRef}
        style={styles.sizeTrack}
        onLayout={(e) => setTrackW(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderTerminate={() => onDrag?.(false)}
        onResponderGrant={(e) => {
          // Browser: Ziehen markiert sonst den Text der Seite
          if (Platform.OS === 'web' && typeof document !== 'undefined') document.body.style.userSelect = 'none';
          trackLeft.current = e.nativeEvent.pageX - e.nativeEvent.locationX;
          onDrag?.(true);
          onChange(valueAt(e.nativeEvent.pageX));
        }}
        onResponderMove={(e) => {
          readLeft();
          onChange(valueAt(e.nativeEvent.pageX));
        }}
        onResponderRelease={() => {
          onDrag?.(false);
          if (Platform.OS === 'web' && typeof document !== 'undefined') document.body.style.userSelect = '';
        }}
        accessibilityRole="adjustable"
        accessibilityLabel={t('Bildgröße')}
        accessibilityValue={{ text: `${Math.round(value * 100)} %` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => onChange(clamp(value + (e.nativeEvent.actionName === 'increment' ? 0.1 : -0.1)))}
      >
        <View style={styles.sizeLine} pointerEvents="none" />
        <View pointerEvents="none" style={[styles.sizeKnob, { width: knob, height: knob, borderRadius: knob / 2, left: center - knob / 2, top: (36 - knob) / 2 }]} />
      </View>
    </View>
  );
}

/**
 * Browser: Liegt der Finger in einer seitlich gewischten Reihe (weitere Fotos, Text-Blätter), wischt er dort
 * erst zurück. Erst auf dem ersten Bild schließt Wischen nach rechts die Seite.
 */
function inScrolledRow(target: unknown): boolean {
  let node = target as { scrollLeft?: number; parentElement?: unknown } | null;
  while (node) {
    if ((node.scrollLeft ?? 0) > 0) return true;
    node = node.parentElement as typeof node;
  }
  return false;
}

const HERO_HEIGHT = 340;
/** Zurück und Teilen über dem Foto: Durchmesser von GlassIconButton */
const HERO_BUTTON = 52;
/** Anteil der Bildschirmhöhe, den das Foto ausgeklappt mindestens einnimmt */
const HERO_SHARE = 0.6;
/** Innenabstand des Blatts oben und unten */
const SHEET_PADDING = space[8] + space[16];
/** Mindestweg in Punkten, ab dem ein Wischen die Details auf- oder zuklappt */
const SWIPE = 48;

const styles = themed(() => StyleSheet.create({
  dots: {
    position: 'absolute',
    bottom: space[48],
    alignSelf: 'center',
    flexDirection: 'row',
    gap: space[6],
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(240,240,240,0.45)' },
  dotActive: { backgroundColor: color.text.primary, width: 16 },
  screen: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle },
  // Kante links, wenn die Seite über dem Feed zur Seite gleitet
  screenEdge: { boxShadow: `-8px 0 24px ${withAlpha(color.shade.black, 0.35)}` },
  underDim: { backgroundColor: color.shade.black },
  flex: { flex: 1 },
  // Platz unter der schwebenden Leiste, wie TAB_BAR_SPACE in TabBar.tsx plus Home-Balken
  pageHead: { minHeight: page.head.minHeight, paddingTop: page.head.paddingTop, marginTop: -space[16], marginBottom: space[8], justifyContent: 'flex-end', paddingBottom: space[16], overflow: 'hidden' },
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
  pageHeadFixed: { marginHorizontal: 0, marginTop: 0, marginBottom: 0 },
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
  resultContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: space[32],
    paddingHorizontal: space[24],
    gap: space[16],
  },
  resultTop: { justifyContent: 'flex-start', paddingTop: space[8], alignItems: 'stretch' },
  // Der Inhalt hat schon 24 seitlich, zusammen 48 wie im leeren Feed
  resultHead: { paddingHorizontal: space[24], alignSelf: 'stretch' },
  resultChildren: { gap: space[12], alignSelf: 'stretch' },
  resultDesk: { justifyContent: 'flex-start', paddingTop: space[48] },
  resultActions: { alignSelf: 'stretch', gap: space[8] },
  hero: { backgroundColor: color.bg.surface },
  heroCustom: { backgroundColor: color.bg.screen, ...groundStyle },
  heroOverlay: { position: 'absolute', left: space[16], bottom: space[48] },
  // Unten liegt das Blatt 32 px über dem Foto
  heroText: { position: 'absolute', left: 0, right: 0, top: 0, bottom: space[32] },
  sheet: {
    marginTop: -space[32],
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: color.bg.screen, ...groundStyle,
    paddingTop: space[8],
    // Mehr Luft links und rechts (Daria, 2026-11-09)
    paddingHorizontal: space[24],
    paddingBottom: space[16],
    // Mehr Luft zwischen den Abschnitten (Daria, 2026-11-09)
    gap: space[20],
  },
  sheetHeadAbove: { zIndex: 10 },
  desktopCard: { borderRadius: radius.xl, overflow: 'hidden', backgroundColor: color.bg.surface },
  // Im Abzug eckig wie die Bilder in der Wand
  desktopCardFramed: { borderRadius: 0 },
  desktopOverlay: { position: 'absolute', left: space[16], bottom: space[16] },
  // Marke auf dem Foto oben links, auf derselben Linie wie Etikett und Punkte unten (16)
  desktopTag: { top: space[16], left: space[16] },
  // Die Pfeile selbst stehen an den Kanten des Fotos: Die Knöpfe rücken um ihren leeren Rand nach außen
  galleryNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space[16], marginHorizontal: -(GALLERY_ARROW - size.icon) / 2 },
  galleryOff: { opacity: 0.3 },
  galleryDots: { flexDirection: 'row', gap: space[6], alignItems: 'center' },
  galleryDot: { backgroundColor: withAlpha(color.text.primary, 0.35) },
  galleryCaption: { ...text.bodySm, color: color.text.secondary, marginTop: space[12] },
  sheetCaption: { ...text.bodySm, color: color.text.secondary, marginBottom: space[12] },
  desktopStacked: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle },
  stackedContent: { paddingLeft: space[16], paddingRight: HERO_DESKTOP_GAP, paddingTop: HERO_DESKTOP_EDGE, paddingBottom: space[48] },
  stackedSheet: { marginTop: space[24], gap: space[20] },
  // Zeile 1 des Rasters: 48 px hoch, Kreuz und Teilen mittig wie das Logo
  desktopBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: space[48], marginBottom: space[8] },
  // Unten fest, die Knöpfe auf der Kante von Foto und Text (ActionBar polstert 16 nach innen)
  desktopActions: { marginBottom: -space[16] },
  besideActions: { marginTop: 'auto', marginHorizontal: -space[16], marginBottom: -space[16] },
  besideRow: { flexDirection: 'row', alignItems: 'flex-start' },
  besidePhoto: { marginRight: HERO_DESKTOP_GAP },
  besideText: { gap: space[20] },
  barStart: { flexDirection: 'row', alignItems: 'center', gap: space[16] },
  barShare: { marginRight: -HERO_DESKTOP_SHARE_INSET },
  // Das Kreuz selbst steht an der Kante des Fotos: Der Knopf rückt um seinen leeren Rand nach außen
  barClose: { marginLeft: -(space[48] - size.icon) / 2 - 3 },
  belowBlock: { marginTop: space[32], gap: space[20] },
  belowLine: { height: StyleSheet.hairlineWidth, backgroundColor: color.line.hairline, marginBottom: space[12] },
  sizeRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[8] },
  sizeTrack: { flex: 1, height: 36, justifyContent: 'center', cursor: 'pointer' } as object,
  // Linie in der Farbe der Icons, nur wenig dünner als ihr Strich (Maria, 2026-12-23)
  sizeLine: { height: 1, backgroundColor: color.text.primary },
  // Punkt mit Rand in Tinte, innen der Hintergrund (Maria, 2026-12-23: „Outline Tinte und innen BG“)
  sizeKnob: { position: 'absolute', backgroundColor: color.bg.screen, borderWidth: 1.5, borderColor: color.text.primary },
  sheetHead: { gap: space[12] },
  // Eingeklappt: durchscheinend wie Glas, das Foto liegt darunter
  sheetGlass: { backgroundColor: color.bg.sheet, overflow: 'hidden' },
  grabberArea: { alignSelf: 'center', paddingHorizontal: space[24], paddingVertical: space[6] },
  grabber: { width: 40, height: 5, borderRadius: 3, backgroundColor: color.line.hairline },
  more: { alignSelf: 'flex-start', minHeight: size.touchTarget, justifyContent: 'center' },
  moreText: { ...text.body, color: color.accent.primary },
  heroButtons: {
    position: 'absolute',
    left: space[16],
    right: space[16],
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
}));

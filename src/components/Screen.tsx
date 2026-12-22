import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, LayoutAnimation, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type ImageSourcePropType } from 'react-native';
import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { themed, color, motion, page, radius, size, space, text, withAlpha, groundStyle } from '../theme/tokens';
import { xHeightTop } from '../theme/fontMetrics';
import { appLook } from '../theme/look';
import { useAppDimensions, useDesktop, usePageGutter, useReachesEdge } from '../theme/layout';
import { useDesktopContentWidth } from './DesktopNav';
import { ActionBar } from './ActionBar';
import { EditButton } from './ActionMenu';
import { DesktopAside } from './DesktopAside';
import { CrownIcon, type CatMood } from './icons/Brand';
import { KaterMessage } from './KaterMessage';
import { KeyboardArea } from './Keyboard';
import { GlassIconButton } from './Glass';
import { NavigationBar } from './NavigationBar';
import { Icon, type IconName } from './icons/Icon';
import { KaterCircle } from './Content';
import { Text } from './T';
import { NudgeScrollProvider, useNudgeScroll } from './Nudge';
import { SectionIndexProvider } from './SectionIndex';
import { t } from '../data/texts';
import type { PhotoText as PhotoTextValue, PlacedSticker } from '../data/types';
import { PhotoTextOverlay } from './PhotoText';
import { StickerOverlay } from './sticker/StickerLayer';
import { PhotoTag } from './PhotoTag';
import { PAPER_FRAME, PaperFrame, paperFrameOn } from './feed/GalleryFrame';
import { dragPan } from '../lib/dragPan';
import { useRegisterTitle } from '../lib/backLabel';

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

export function PageHead({ title, note, fixed, motif, inset: insetProp, rename, aside }: { title: string; note?: string; fixed?: boolean; motif?: PageMotif; inset?: number; rename?: PageRename; aside?: ReactNode }) {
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
  const long = !oneLine && longest > page.head.titleFit.title;
  const veryLong = !oneLine && longest > page.head.titleFit.heading;
  return (
    <View style={[styles.pageHead, { paddingHorizontal: inset, marginHorizontal: -inset }, fixed && styles.pageHeadFixed, wideNav && [styles.pageHeadNoArt, { marginTop: -space[16] + xHeightTop(text.pageTitle) - xHeightTop(veryLong ? text.pageTitleVeryLong : long ? text.pageTitleLong : text.pageTitle) }]]}>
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
          <Text noTranslate style={[styles.pageHeadTitle, styles.pageHeadShrink, long && styles.pageHeadTitleLong, veryLong && styles.pageHeadTitleVeryLong]} accessibilityRole="header">
            {lines.join('\n')}
          </Text>
          <View style={[styles.pageHeadAfter, { height: (veryLong ? text.pageTitleVeryLong : long ? text.pageTitleLong : text.pageTitle).lineHeight }]}>
            <EditButton ink={color.text.primary} label={rename.label} onPress={() => setDraft(title)} />
          </View>
        </View>
      ) : aside ? (
        <View style={styles.pageHeadAside}>
          <Text noTranslate style={[styles.pageHeadTitle, styles.pageHeadShrink, long && styles.pageHeadTitleLong, veryLong && styles.pageHeadTitleVeryLong]} accessibilityRole="header">
            {lines.join('\n')}
          </Text>
          {aside}
        </View>
      ) : (
        <Text noTranslate style={[styles.pageHeadTitle, long && styles.pageHeadTitleLong, veryLong && styles.pageHeadTitleVeryLong]} accessibilityRole="header">
          {lines.join('\n')}
        </Text>
      )}
      {note ? <Text noTranslate style={styles.pageHeadNote}>{note}</Text> : null}
    </View>
  );
}

export function SubScreen({ title, subtitle, navigation, onLeadingPress, actions, children, header, trailing, tabBar, motif, rename, actionsStacked, backLabel }: SubScreenProps) {
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const { desktop: deskActions } = useDesktop();
  // Deaktivierte Buttons können zu dem Feld scrollen, das noch fehlt (Nudge.tsx)
  const scrollRef = useRef<ScrollView>(null);
  const nudgeScroll = useNudgeScroll(scrollRef);
  // Liegt Inhalt unter der festen Leiste? Dann zeigt eine Linie ihre Unterkante (Daria, 2026-11-29, Visitenkarte)
  const [scrolled, setScrolled] = useState(false);
  return (
    // Abschnittsüberschriften im Inhalt melden sich für den Schnellsprung im Kopf an (SectionIndex.tsx)
    <SectionIndexProvider>
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {header ?? <NavigationBar title="" variant={navigation} onLeadingPress={onLeadingPress} trailing={trailing} backLabel={backLabel ? t(backLabel) : undefined} />}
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
  /** Immer sichtbar: Status, Titel, Kennzahlen */
  summary: ReactNode;
  /** Details, die sich einklappen lassen */
  children: ReactNode;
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
  summary,
  children,
  scrollToEndOnOpen,
  slideIn,
}: HeroScreenProps) {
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
  const onPhotoPress = () => {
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
        imageOverlay={imageOverlay}
        onBackPress={onBackPress}
        onSharePress={onSharePress}
        summary={summary}
        actions={actions}
        scrollToEndOnOpen={scrollToEndOnOpen}
      >
        {children}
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
            accessibilityLabel={collapsed ? (chromeHidden ? t('Bedienelemente einblenden') : t('Bedienelemente ausblenden')) : t('Foto groß ansehen')}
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
                      <Image
                        source={source}
                        style={StyleSheet.absoluteFill}
                        contentFit="cover"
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
              <Image
                source={image}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                accessibilityLabel={imageLabel}
              />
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
/** Mindestbreite der Spalte neben dem Foto. Sie reicht bis zur rechten Linie des Rasters. */
const HERO_DESKTOP_PANEL = 360;
/** Oben und unten frei: die Linie von Zeile 1 des Desktop-Rasters */
const HERO_DESKTOP_EDGE = space[24] + space[4];
/** Fuge zwischen Foto und Spalte, wie überall im Raster */
const HERO_DESKTOP_GAP = space[48];
/** Seitenverhältnis der Fotokarte, wie die Posts im Feed (4:5) */
const HERO_DESKTOP_RATIO = 4 / 5;
/** Um so viel größer (Fläche) muss das Foto über dem Text werden, damit es dorthin rückt */
const HERO_DESKTOP_STACK_GAIN = 1.3;
/** Untereinander: Text höchstens so breit, damit die Zeilen lesbar bleiben */
const HERO_DESKTOP_STACK_TEXT = 520;
/** Untereinander: Anteil der Fensterhöhe für das Foto */
const HERO_DESKTOP_STACK_SHARE = 0.72;
/** Blätterknöpfe unter dem Foto */
const GALLERY_ARROW = size.touchTarget;
/** Breite der Vorschaubilder unter dem Foto */
const GALLERY_THUMB = 48;

/** Abzug um die Fotokarte, wenn der Look ihn hat */
function Frame({ on, children }: { on: boolean; children: ReactNode }) {
  return on ? <PaperFrame>{children}</PaperFrame> : <>{children}</>;
}

/**
 * Detailseite am Desktop (Daria, 2026-11-28): Das Foto steht links als hohe Karte im Format der Posts, rechts daneben
 * steht alles, was am Handy im Blatt liegt, immer aufgeklappt. Pfeile und Pfeiltasten blättern durch mehrere Fotos,
 * Escape schließt.
 */
function HeroDesktop({
  images,
  hero,
  imageLabel,
  imageTags,
  photoText,
  stickers,
  imageOverlay,
  onBackPress,
  onSharePress,
  summary,
  actions,
  scrollToEndOnOpen,
  children,
}: {
  images: ImageSourcePropType[];
  hero?: ReactNode;
  imageLabel?: string;
  imageTags?: (string | undefined)[];
  photoText?: PhotoTextValue;
  stickers?: PlacedSticker[];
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
  const variant = galleryVariant();
  // Blättern unter dem Foto statt darauf: Die Zeile nimmt unten Platz weg
  const navBelow = count > 1 && variant.nav !== 'inside' && !hero;
  const navHeight = navBelow ? space[16] + (variant.nav === 'strip' ? GALLERY_THUMB / HERO_DESKTOP_RATIO : GALLERY_ARROW) : 0;
  // Ganzes Foto statt Ausschnitt: Die Karte nimmt das Format des ersten Fotos an
  const [natural, setNatural] = useState<number>();
  const ratio = variant.whole && natural && !hero ? Math.min(2, Math.max(HERO_DESKTOP_RATIO, natural)) : HERO_DESKTOP_RATIO;
  // Karte so groß, wie sie ins Fenster passt: Höhe aus dem Fenster, nicht aus der Fläche (Daria, 2026-11-28)
  const sideHeight = Math.max(
    0,
    Math.min(windowHeight - 2 * HERO_DESKTOP_EDGE - navHeight, (stage.width - HERO_DESKTOP_PANEL - 2 * HERO_DESKTOP_GAP - space[16] - edge) / ratio + edge) - edge,
  );
  const stackHeight = Math.max(
    0,
    Math.min(windowHeight * HERO_DESKTOP_STACK_SHARE - navHeight, (stage.width - space[16] - HERO_DESKTOP_GAP - edge) / ratio + edge) - edge,
  );
  // Foto über dem Text, wenn es dort deutlich größer wird als neben dem Text
  const stacked = variant.stack && stage.width > 0 && stackHeight * stackHeight > HERO_DESKTOP_STACK_GAIN * sideHeight * sideHeight;
  const cardHeight = stacked ? stackHeight : sideHeight;
  const cardWidth = cardHeight * ratio;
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
              <Image
                source={images[page]}
                style={StyleSheet.absoluteFill}
                contentFit={variant.whole ? 'contain' : 'cover'}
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
            {count > 1 && !navBelow ? (
              <>
                <View style={styles.desktopDots} pointerEvents="none">
                  {images.map((_, i) => (
                    <View key={i} style={[styles.dot, i === page && styles.dotActive]} />
                  ))}
                </View>
                {page > 0 ? (
                  <View style={[styles.desktopArrow, styles.desktopArrowLeft]}>
                    <GlassIconButton icon="chevron-left" accessibilityLabel={t('Voriges Foto')} onPress={() => go(page - 1)} />
                  </View>
                ) : null}
                {page < count - 1 ? (
                  <View style={[styles.desktopArrow, styles.desktopArrowRight]}>
                    <GlassIconButton icon="chevron-right" accessibilityLabel={t('Nächstes Foto')} onPress={() => go(page + 1)} />
                  </View>
                ) : null}
              </>
            ) : null}
          </View>
        </Frame>
        {navBelow && variant.nav === 'arrows' ? (
          <View style={styles.galleryNav}>
            <View style={!page && styles.galleryOff}>
              <GlassIconButton diameter={GALLERY_ARROW} icon="chevron-left" accessibilityLabel={t('Voriges Foto')} onPress={() => go(page - 1)} />
            </View>
            <View style={styles.galleryDots} pointerEvents="none">
              {images.map((_, i) => (
                <View key={i} style={[styles.dot, styles.galleryDot, i === page && styles.dotActive]} />
              ))}
            </View>
            <View style={page === count - 1 && styles.galleryOff}>
              <GlassIconButton diameter={GALLERY_ARROW} icon="chevron-right" accessibilityLabel={t('Nächstes Foto')} onPress={() => go(page + 1)} />
            </View>
          </View>
        ) : null}
        {navBelow && variant.nav === 'strip' ? (
          <View style={styles.galleryStrip}>
            {images.map((source, i) => (
              <Pressable
                key={i}
                onPress={() => go(i)}
                accessibilityRole="button"
                accessibilityLabel={t('{imageLabel}, {i} von {images}', { imageLabel: imageLabel ?? t('Foto'), i: i + 1, images: count })}
                style={[styles.galleryThumb, i === page ? styles.galleryThumbOn : styles.galleryThumbOff]}
              >
                <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" />
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    ) : null;
  const bar = (
    <View style={[styles.desktopBar, appLook.isMono && styles.desktopBarBare]}>
      {onBackPress ? <GlassIconButton diameter={space[48]} icon="close" accessibilityLabel={t('Schließen')} onPress={onBackPress} /> : <View />}
      {onSharePress ? <GlassIconButton diameter={space[48]} icon="send" accessibilityLabel={t('Teilen')} onPress={onSharePress} /> : null}
    </View>
  );
  const sheet = (
    <>
      <View style={styles.sheetHeadAbove}>{summary}</View>
      {children}
    </>
  );
  if (stacked) {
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
            >
              <View style={{ width: cardWidth + edge }}>{bar}</View>
              {photo}
              <View style={[styles.stackedSheet, { width: Math.min(Math.max(cardWidth + edge, HERO_DESKTOP_PANEL), HERO_DESKTOP_STACK_TEXT) }]}>{sheet}</View>
            </ScrollView>
            {actions ? (
              <View style={styles.desktopActions}>
                <ActionBar>{actions}</ActionBar>
              </View>
            ) : null}
          </NudgeScrollProvider>
        </KeyboardArea>
      </Animated.View>
    );
  }
  return (
    <Animated.View
      style={[styles.desktop, { opacity: fade }]}
      onLayout={(e) => setStage({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
    >
      <View style={styles.desktopStage}>{photo}</View>
      <View style={styles.desktopPanel}>
        {bar}
        <KeyboardArea style={styles.flex}>
          <NudgeScrollProvider value={nudge}>
            <ScrollView
              ref={scrollRef}
              style={styles.flex}
              contentContainerStyle={styles.desktopSheet}
              keyboardShouldPersistTaps="handled"
              scrollEventThrottle={16}
              onScroll={(e) => nudge.onScroll(e.nativeEvent.contentOffset.y)}
              onContentSizeChange={() => {
                if (!scrollToEndOnOpen || scrolledToEnd.current) return;
                scrolledToEnd.current = true;
                setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 350);
              }}
            >
              {sheet}
            </ScrollView>
            {/* Knöpfe so breit wie die Spalte, Unterkante auf der Unterkante des Fotos */}
            {actions ? (
              <View style={styles.desktopActions}>
                <ActionBar>{actions}</ActionBar>
              </View>
            ) : null}
          </NudgeScrollProvider>
        </KeyboardArea>
      </View>
    </Animated.View>
  );
}

/** Entwurf: Varianten der Bildergalerie am Desktop, zum Vergleich über localStorage `galerie` und `stapel` */
function galleryVariant(): { nav: 'inside' | 'arrows' | 'strip'; stack: boolean; whole: boolean } {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return { nav: 'inside', stack: false, whole: false };
  const nav = window.localStorage?.getItem('galerie');
  return { nav: nav === 'pfeile' ? 'arrows' : nav === 'leiste' ? 'strip' : 'inside', stack: window.localStorage?.getItem('stapel') === '1', whole: window.localStorage?.getItem('format') === 'ganz' };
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
  // Desktop: Foto als hohe Karte links, Spalte mit Text und Knöpfen rechts
  // Foto und Spalte sind gleich hoch: oben und unten dieselbe Linie, rechts die Linie der rechten Spalte
  desktop: { flex: 1, flexDirection: 'row', backgroundColor: color.bg.screen, ...groundStyle, paddingRight: HERO_DESKTOP_GAP, paddingBottom: HERO_DESKTOP_EDGE },
  // Foto an der linken Linie des Rasters und an der Linie von Zeile 1, die Spalte direkt daneben
  desktopStage: { paddingLeft: space[16], paddingTop: HERO_DESKTOP_EDGE, marginRight: HERO_DESKTOP_GAP },
  desktopCard: { borderRadius: radius.xl, overflow: 'hidden', backgroundColor: color.bg.surface },
  // Im Abzug eckig wie die Bilder in der Wand
  desktopCardFramed: { borderRadius: 0 },
  desktopOverlay: { position: 'absolute', left: space[16], bottom: space[16] },
  // Marke auf dem Foto oben links, auf derselben Linie wie Etikett und Punkte unten (16)
  desktopTag: { top: space[16], left: space[16] },
  desktopDots: { position: 'absolute', bottom: space[16], alignSelf: 'center', flexDirection: 'row', gap: space[6] },
  desktopArrow: { position: 'absolute', top: '50%', marginTop: -24 },
  desktopArrowLeft: { left: space[12] },
  desktopArrowRight: { right: space[12] },
  // Die Pfeile selbst stehen an den Kanten des Fotos: Die Knöpfe rücken um ihren leeren Rand nach außen
  galleryNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space[16], marginHorizontal: -(GALLERY_ARROW - size.icon) / 2 },
  galleryOff: { opacity: 0.3 },
  galleryDots: { flexDirection: 'row', gap: space[6], alignItems: 'center' },
  galleryDot: { backgroundColor: withAlpha(color.text.primary, 0.35) },
  galleryStrip: { flexDirection: 'row', gap: space[8], marginTop: space[16] },
  galleryThumb: { width: GALLERY_THUMB, height: GALLERY_THUMB / HERO_DESKTOP_RATIO, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: color.bg.surface },
  galleryThumbOn: { borderWidth: 2, borderColor: color.text.primary },
  galleryThumbOff: { opacity: 0.5 },
  desktopStacked: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle },
  stackedContent: { paddingLeft: space[16], paddingRight: HERO_DESKTOP_GAP, paddingTop: HERO_DESKTOP_EDGE, paddingBottom: space[48] },
  stackedSheet: { marginTop: space[24], gap: space[20] },
  desktopPanel: { flex: 1, minWidth: HERO_DESKTOP_PANEL, marginTop: HERO_DESKTOP_EDGE },
  // Zeile 1 des Rasters: 48 px hoch, Kreuz und Teilen mittig wie das Logo
  desktopBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: space[48], marginBottom: space[8] },
  // Mono: Die Knöpfe haben keine Fläche. Die Zeichen selbst stehen an den Kanten von Foto und Text (Daria,
  // 2026-11-28: „Padding?“), dafür rückt die Leiste um den leeren Rand der Knöpfe (48 − 26) / 2 nach außen.
  desktopBarBare: { marginHorizontal: -11 },
  desktopActions: { marginHorizontal: -space[16], marginBottom: -space[16] },
  desktopSheet: { paddingTop: space[8], paddingBottom: space[24], gap: space[20] },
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

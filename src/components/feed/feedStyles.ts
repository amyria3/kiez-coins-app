// Styles des Feeds (aus src/app/feed.tsx, 2026-11-15).
import { Platform, StyleSheet } from 'react-native';
import { themed, color, space, text, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { DESKTOP_DAY_WIDTH, DESKTOP_SWITCH_WIDTH, FEED_INSET, FEED_POST_MAX_WIDTH } from '@kiezcoins/ui/theme/layout';
import { COMPOSE_HEADER } from './feedConstants';
import { ROW_TWO } from '@kiezcoins/ui/components/desktopColumns';

export const styles = themed(() => StyleSheet.create({
  // Hinweis „Dein Post wurde verschoben.“ an der Stelle des Posts (Daria, 2026-11-16)
  movedNotice: { paddingHorizontal: FEED_INSET, paddingVertical: space[8] },
  // Ohne Netz (PendingHint): eine Zeile über den Posts, eingerückt wie sie
  pending: { paddingHorizontal: FEED_INSET, paddingBottom: 0, marginBottom: -space[16] },
  loading: { alignItems: 'center', paddingVertical: space[48] },
  screen: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle },
  flex: { flex: 1 },
  // Desktop: Umschalter schmaler als die Lesebreite, mittig über dem Inhalt darunter (Daria, 2026-11-29: „wieder
  // nicht klar, wie sich Platz rechts und links verteilt“)
  tabsRowCentered: { justifyContent: 'center' },
  desktopSwitch: { flexGrow: 0, flexBasis: 'auto', width: '100%', maxWidth: DESKTOP_SWITCH_WIDTH },
  // Desktop: Wand aus Posts, zwei nebeneinander, oben bündig (Daria, 2026-11-28)
  // Geschwister rücken enger als Bereiche (Daria, 2026-11-30: „genau GLEICHE abstände, obwohl die karten gleiche ITEMS
  // derselben Hierarchie sind, aber links und rechts befinden sich komplett andere … Komponenten“): 32 px zwischen zwei
  // Posts (Karten bringen je 16 px Rand mit) und zwischen den Reihen, 48 px bis zur Seitenleiste und zur rechten Spalte.
  pair: { flexDirection: 'row', alignItems: 'flex-start' },
  wallGap: { height: space[32] },
  // Erste Reihe 48 px unter den Schaltern, auf einer Linie mit „Posten“ links und dem Kater rechts
  listTopWall: { paddingTop: space[40] },
  // Mit Suchfeld darüber: Das Feld bringt 16 px Abstand mit, zusammen wieder 48
  listTopWallSearch: { paddingTop: space[32] },
  // Blase des Katers über der Wand: darunter die Fuge des Rasters
  wallHead: { marginBottom: space[48] },
  pairCell: { flex: 1, minWidth: 0 },
  // Desktop: Tageskopf und Stapel so breit wie die Umschalter darüber und auf derselben Achse, Ränder je 16 wie die
  // Zeile der Umschalter (Daria, 2026-11-29: „breite angleichen und mittig stellen“)
  routineDesktop: { width: '100%', maxWidth: DESKTOP_SWITCH_WIDTH + 2 * FEED_INSET },
  // Desktop mit einer Spalte Posts: Alles steht in dieser einen Spalte (Daria, 2026-12-21: „wenn die Posts einspaltig
  // sind sollte alles einspaltig sein“). Gruß, Umschalter, Suchfeld, Hinweise und Posts teilen Breite und Kanten. Die
  // Breite gibt der Post vor (FEED_POST_MAX_WIDTH, begründet in theme/layout.ts), jede Zeile bringt ihre 16 Rand mit.
  // Vorher standen drei Breiten untereinander: Gruß an der Seitenkante, Umschalter 460, Post 420.
  column: { width: '100%', maxWidth: FEED_POST_MAX_WIDTH, alignSelf: 'center' },
  // Desktop, Routine: eine Spalte so breit wie der Tag (`DESKTOP_DAY_WIDTH`), jede Zeile bringt ihre 16 Rand mit.
  // Umschalter, Tageskopf, Karten und Stapel teilen Breite und Kanten wie in `column`.
  routineColumn: { width: '100%', maxWidth: DESKTOP_DAY_WIDTH + 2 * FEED_INSET, alignSelf: 'center' },
  clip: { overflow: 'hidden' },
  // Inhalt in `clip` behält seine eigene Höhe, auch wenn der Rahmen beim Zufahren kleiner wird (2026-12-03, iOS)
  measured: { flexShrink: 0 },
  // Platz des Suchfelds: Rand wie der Feed, etwas Abstand zum Umschalter (Daria, 2026-11-13), mehr Luft zum ersten Post
  // darunter (Daria, 2026-11-28). Der Container gibt ihn vor, nicht das Feld (Flex-Regel).
  searchSlot: { paddingHorizontal: FEED_INSET, paddingTop: space[4], paddingBottom: space[16] },
  // Desktop während der Suche: Kopf und Switch sind weg, das Feld steht oben bündig mit dem ersten Eintrag der
  // Seitenleiste und der rechten Spalte, Zeile 2 des Rasters (Maria, 2026-12-21: „die Search auf die gleiche Ebene mit
  // Routine ‚aligned top‘“). Vorher klebte es mit 4 px am Fensterrand.
  searchSlotAlone: { paddingTop: ROW_TWO },
  centered: { alignSelf: 'center' },
  // Unsichtbar messen: ohne Platz im Ablauf, ohne Klicks
  measureHidden: { position: 'absolute', opacity: 0, left: 0, top: 0, pointerEvents: 'none' },
  // Etwas mehr Abstand zwischen den Posts (Daria, 2026-11-09)
  list: { gap: space[32] },
  listTop: { paddingTop: space[8] },
  listGrow: { flexGrow: 1 },
  // Unten etwas Luft über der Leiste, oben trennt schon der Abstand der Liste
  emptyFooter: { flex: 1, justifyContent: 'center', paddingBottom: space[12] },
  emptyState: { paddingTop: 0 },
  searchNote: { ...text.body, color: color.text.secondary, paddingHorizontal: FEED_INSET, paddingTop: space[8] },
  composeHeader: { height: COMPOSE_HEADER, flexDirection: 'row', alignItems: 'center', gap: space[4], paddingHorizontal: space[8] },
  composeLine: { ...text.title, flex: 1, color: color.text.primary },
  composeSheet: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  tabsRowJoined: { paddingTop: 0 },
  noBrowserPan: Platform.OS === 'web' ? ({ touchAction: 'none' } as object) : {},
  // Kopf liegt über der Liste, damit das Blatt mit dem Monat sie überdecken kann
  headerLayer: { zIndex: 10, elevation: 10 },
  monthLayer: { position: 'absolute', left: 0, right: 0, height: 0 },
  // Unten 24 plus 8 Abstand der Liste: 32 bis zur ersten Kartenreihe, wie zwischen den Gruppen (Daria, 2026-11-14)
  calendarSlot: { paddingHorizontal: FEED_INSET, paddingTop: space[4], paddingBottom: space[24], backgroundColor: color.bg.screen, ...groundStyle },
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[8],
    backgroundColor: color.bg.screen, ...groundStyle,
    paddingTop: space[8],
    paddingBottom: space[8],
    paddingLeft: FEED_INSET,
  },
}));

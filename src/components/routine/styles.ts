import { StyleSheet } from 'react-native';

import { appLook } from '@kiezcoins/ui/theme/look';
import { themed, color, emphasis, font, radius, space, stroke, text, withAlpha, groundStyle, shapes } from '@kiezcoins/ui/theme/tokens';
import { LEGEND_DAY } from './constants';
import { baselineBottom } from '@kiezcoins/ui/theme/fontMetrics';

export const styles = themed(() => StyleSheet.create({
  // Bilanz in der Tinte von „Neu anfangen“, dafür im leichten Schnitt (Maria, 2026-12-22: „Schrift gern das andere
  // Schwarz, dafür dünner“, „Also diese Farbe mindestens“)
  calEnded: { ...text.bodySm, fontFamily: font.light, color: color.text.primary, textAlign: 'right' },
  calSummaryText: { ...text.bodySm, fontFamily: font.light, color: color.text.primary },
  calSummaryLabel: { ...text.bodyLarge, fontFamily: font.light, color: color.text.primary },
  // Zählung beendeter Karten als Knopf zum Papierkorb, rechtsbündig wie bisher
  calEndedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', alignSelf: 'flex-end', gap: space[6], borderRadius: radius.sm, paddingHorizontal: space[4], marginRight: -space[4] },
  calEndedHover: { backgroundColor: color.bg.surface },
  // Kopf: Monat links, „Bilanz ▾“ rechts; beide eigene Knöpfe, damit ein Tipp nur das eine aufklappt
  calHeadMonth: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: space[6] },
  calSummaryToggle: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: space[6] },
  // Aufgeklappte Bilanz unter dem Knopf, rechtsbündig
  // Luft um „Neu anfangen“ (Maria, 2026-12-22, zwei Pins: „mehr space“ darüber und darunter)
  calSummary: { alignItems: 'flex-end', gap: space[8], marginBottom: space[32] },
  calSummaryLegend: { justifyContent: 'flex-end', marginTop: 0 },
  chevronDown: { transform: [{ rotate: '90deg' }] },
  chevronUp: { transform: [{ rotate: '-90deg' }] },
  dayBar: { ...text.bodySm, marginTop: space[4], color: color.text.secondary },
  group: { gap: space[12] },
  groupHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: space[12],
  },
  groupTitle: {
    ...text.settingsHeading,
    color: color.text.primary,
  },
  groupCount: {
    ...text.bodyLarge,
    color: color.text.secondary,
  },
  // Zählung neben dem Monat: eine Zeile mit Abstand vor jedem Punkt, sonst untereinander (CountLine)
  countLine: { flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', columnGap: space[4] },
  countStacked: { flexDirection: 'column', alignItems: 'flex-start' },
  card: {
    // Weniger rund (Daria, 2026-11-12): vorher 30, dann 16, jetzt Maß aller Karten (2026-11-13)
    borderRadius: radius.md,
    padding: 14,
    gap: space[6],
    ...(color.routine.cardLine ? { borderWidth: 1, borderColor: color.routine.cardLine } : null),
    ...(color.routine.cardRaised
      ? { shadowColor: color.shade.black, shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 }
      : null),
  },
  // Wächst mit der Mindesthöhe der Karte; die Knöpfe stehen unten (`actions` mit marginTop auto), Zeit, Titel und Ort oben
  cardBody: { gap: space[8], flexGrow: 1 },
  // Entwurf Desktop (Daria, 2026-11-30: „So viel Platz!“): mehr Innenraum und ein größerer Titel, die Karte steht ruhiger.
  // Seit 2026-12-21 auch am Handy, mit Mindesthöhe (Maria: „Größere Karten wären auf jeden Fall wichtig“): Die Karte ist
  // die Fläche zum Wischen und Ziehen, die Knöpfe stehen unten, der Titel oben.
  cardRoomy: { padding: space[24], gap: space[12] },
  // Desktop (Maria, 2026-12-21: „In dieser Ansicht brauchen Karten mehr Padding“): Die Karte ist dort 480 breit und bis
  // 400 hoch, 24 innen wirkt gedrängt. 32 ringsum, aufgeklappt unten 40, damit das Verhältnis zum Handy bleibt.
  cardRoomyDesk: { padding: space[32] },
  titleRoomy: { fontSize: 24, lineHeight: 30, letterSpacing: -0.3 },
  // Kurze Titel größer (Maria, 2026-12-22), Schriftgröße je Stufe aus `titleFit`
  titleLarge: { ...text.cardTitleLarge },
  titleMedium: { ...text.cardTitleMedium },
  // Nur der Inhalt, die Kartenfarbe bleibt (Daria, 2026-11-28: „Gelb sollte gleich bleiben“)
  cardHumble: { opacity: emphasis.humble },
  // Aufgeklappt unten nach den Knöpfen etwas mehr Luft (Daria, 2026-11-28: „mehr Gap … das beim Antippen“)
  cardOpen: { paddingBottom: space[32] },
  cardOpenDesk: { paddingBottom: space[40] },
  cardRest: { gap: space[8], flexGrow: 1 },
  head: { gap: space[2] },
  meta: {
    ...text.labelSm,
    color: color.routine.inkSoft,
  },
  // Name des Stapels vor der Zeit (Daria, 2026-11-30): gleiche Schrift, in voller Tinte
  metaStack: { color: color.routine.ink },
  /** Kopfzeile mit Profilkreisen der Gruppe davor (gemeinsame Kalender, 2026-12-28) */
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  metaRowText: { flex: 1 },
  title: {
    ...text.listTitle,
    color: color.routine.ink,
  },
  struck: { textDecorationLine: 'line-through' },
  sub: {
    ...text.bodySm,
    color: color.routine.inkSoft,
  },
  state: {
    ...text.label,
    color: color.routine.inkSoft,
    paddingVertical: 11,
  },
  stateQuiet: { paddingVertical: 0 },
  bar: { flexDirection: 'row', gap: space[4], marginTop: space[4] },
  // Offen als Umriss, erledigt gefüllt, ausgesetzt oder nicht mehr zu schaffen grau (Daria, 2026-11-27)
  segment: { flex: 1, flexBasis: 0, height: 4, borderRadius: 2, borderWidth: 1, borderColor: color.routine.ink, overflow: 'hidden' },
  segmentFill: { height: '100%', backgroundColor: color.routine.ink },
  segmentGreyed: { borderWidth: 0, backgroundColor: color.routine.inkTrack },
  // Ausgeklappte Karte (Daria, 2026-11-28): Kater auf der Karte und die Woche Tag für Tag
  // Spürbar Luft zwischen den Gruppen: Kopf mit Balken, Kater, Woche, Knöpfe (Daria, 2026-11-28: „mehr Gap“)
  detail: { gap: space[16], marginTop: space[12], marginBottom: space[8] },
  detailWeek: { gap: space[8] },
  detailKater: { flexDirection: 'row', alignItems: 'flex-end', gap: space[8] },
  // Kater steht auf der Grundlinie der letzten Zeile, nicht auf der Unterlänge (Maria, 2026-12-21: „immer die base“)
  detailKaterAvatar: { marginBottom: baselineBottom(text.bodySm) },
  detailKaterText: { ...text.bodySm, color: color.routine.ink, flex: 1 },
  detailText: { ...text.bodySm, color: color.routine.ink },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  weekDay: { alignItems: 'center', gap: space[4], flex: 1 },
  weekLabel: { ...text.small, color: color.routine.inkSoft },
  weekDot: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.2, borderColor: color.routine.ink, alignItems: 'center', justifyContent: 'center' },
  weekDotDone: { backgroundColor: color.routine.ink },
  weekDotGrey: { borderWidth: 0, backgroundColor: color.routine.inkTrack },
  weekDotToday: { borderWidth: 2.5 },
  weekDotFree: { borderColor: color.routine.inkTrack },
  weekSkip: { width: 10, height: 1.5, borderRadius: 1, backgroundColor: color.routine.inkSoft },
  // Buttons mit festem Abstand beieinander; nur „•••“ rückt nach rechts (Daria, 2026-11-13)
  // Unten in der Karte (Maria, 2026-12-21, größere Karten): `auto` schiebt die Knöpfe an den unteren Rand
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[8],
    marginTop: 'auto',
    // Maria, 2026-12-21, 12:06 („diese Karte speziell“): Bei voller Karte klebten die Knöpfe am Ort, jetzt Luft davor
    paddingTop: space[16],
  },
  more: { marginLeft: 'auto' },
  shrink: { flexShrink: 1 },
  // Mitte des freien Raums: auto links und rechts, ••• daneben ohne auto
  middle: { marginHorizontal: 'auto' },
  // Im Browser markiert Ziehen mit der Maus sonst den Text, und die Karte bleibt stehen
  swipe: { flex: 1, userSelect: 'none' },
  // Angehoben liegt die Karte über den anderen
  swipeLifted: { zIndex: 2, elevation: 8 },
  aside: { overflow: 'hidden' },
  dragFace: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.md, overflow: 'hidden' },
  dragFaceLayer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'center', paddingHorizontal: space[24] },
  dragFaceLayerDesk: { paddingHorizontal: space[32] },
  dragFaceLabel: { alignItems: 'center', gap: space[4] },
  dragFaceText: { ...text.listTitle },
  cardLifted: {
    shadowColor: color.shade.black,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },

  hand: {
    height: 34,
    minWidth: 96,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space[16],
  },
  // Klein: gleiche Form, eine Stufe kleiner, in der Höhe der Zeile (Daria, 2026-11-30: „Form / stroke um + Task“)
  handSmall: { height: 28, minWidth: 0, paddingHorizontal: space[12] },
  handLabelSmall: { ...text.labelSm },
  // Schmaler als vorher (124), damit die drei Punkte daneben passen
  handFilled: { minWidth: 108 },
  // Mittig, auch zweizeilig (Daria, 2026-11-29: „gern zentriert“)
  handLabel: { ...text.label, textAlign: 'center', flexShrink: 1 },
  handRow: { flexDirection: 'row', alignItems: 'center', gap: space[6] },
  pressed: { opacity: 0.7 },
  // Derselbe Abstand wie zwischen den Gruppen (32, Daria, 2026-11-14)
  cal: { gap: space[8] },
  calHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: space[12],
  },
  // Die Tage sind 88 % ihrer Spalte breit; um 3 pt breiter, damit die Kreise links und rechts bündig mit Monat und
  // Tageszeile stehen (Daria, 2026-11-14: „Padding angleichen“)
  calGrid: { marginHorizontal: -3 },
  // Blatt über der Liste: deckt die Woche darunter ab, unten rund mit Schatten (Daria, 2026-11-14)
  panel: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: space[20],
    paddingTop: space[4],
    paddingBottom: space[16],
    backgroundColor: color.bg.screen, ...groundStyle,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
    shadowColor: color.shade.black,
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
  // Fläche unter dem Blatt bis zum unteren Rand: Antippen klappt den Monat zu
  panelBackdrop: { position: 'absolute', top: 0, left: 0, right: 0, height: 4000 },
  // Abstand unter jeder Zeile statt Zeilenabstand, damit er beim Einklappen mitgeht
  calRow: { flexDirection: 'row', paddingBottom: space[6] },
  calRowClip: { overflow: 'hidden' },
  calWeekday: {
    ...text.small,
    width: `${100 / 7}%`,
    textAlign: 'center',
    color: color.text.secondary,
  },
  // Legende unter dem Monat (Klartext): Kreis und Wort dicht, zwischen den Paaren mehr Luft. 12 pt bis zu den Kreisen
  // darüber (6 pt Zeilenabstand plus 6 pt)
  // Drei Paare (2026-11-30): In der schmalen rechten Spalte bricht das dritte in die nächste Zeile
  legend: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[16], rowGap: space[4], marginTop: space[6] },
  // Neu anfangen unter der Legende, bündig mit der linken Linie des Monats
  // „Neu anfangen“ schwebt rechts unter dem Monat wie „Nach Typ sortieren“ (Daria, 2026-11-30)
  restart: { alignSelf: 'flex-end', marginTop: space[16], opacity: 0.85 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space[6] },
  // Wie die Textzeile zum Tag darunter: beide zusammen erklären, was im Monat steht
  legendText: { ...text.bodySm, color: color.text.secondary },
  // 1 pt tiefer: so steht der Kreis mittig zu den Ziffern daneben, nicht zur Zeilenhöhe (Raster, 2026-11-29)
  legendDay: { width: LEGEND_DAY, height: LEGEND_DAY, borderRadius: 999, backgroundColor: color.routine.day, marginTop: 1 },
  calCell: { width: `${100 / 7}%`, alignItems: 'center' },
  calDay: {
    width: '88%',
    aspectRatio: 1,
    borderRadius: 999,
    backgroundColor: color.routine.day,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Klartext (2026-11-29): Geschafft ist ein Kreis in Tinte, die Zahl weiß. Darin liegen die Einträge als Blasen.
  // Tinte heißt hier die Schrift auf dem Grund (`text.primary`), nicht `routine.ink`: Die ist bei Nacht dunkel für helle
  // Flächen wie den Marker, Kreis und Zahl verschwanden dann auf dem dunklen Grund (Daria, 2026-12-01: „Kontrast / Design“).
  calDayDone: { backgroundColor: appLook.isKlartext ? color.text.primary : color.routine.task },
  calDayPicked: { borderWidth: 2, borderColor: color.accent.primary },
  calDayToday: { borderWidth: 1.5, borderColor: color.text.primary },
  /** Klartext: heute und geschafft, ein Ring mit weißem Abstand um den Kreis */
  calDayTodayDone: { outlineWidth: 1.5, outlineStyle: 'solid', outlineColor: color.text.primary, outlineOffset: 2 } as object,
  /** Klartext: Einträge des Tages als Blasen am Rand, dort abgeschnitten */
  calDayClip: { overflow: 'hidden' },
  calBubble: { position: 'absolute', borderRadius: 999 },
  calNum: {
    ...text.bodyLarge,
    color: color.text.primary,
  },
  /** Klartext: gewählter Tag, der Kreis in Senf (2026-11-30) */
  calDayPickedOn: { backgroundColor: color.nav.selectedFill ?? color.routine.day },
  /** Klartext: gewählt und geschafft, die Tinte bleibt, ein Ring in Senf zeigt die Wahl */
  calDayPickedDone: { borderWidth: 3, borderColor: color.nav.selectedFill ?? color.routine.ink },
  /** Auf dem Marker steht die Zahl in Tinte, auch im geschafften Kreis */
  calNumPicked: { color: color.routine.ink },
  calNumDone: { color: appLook.isKlartext ? color.bg.screen : color.routine.ink, fontFamily: font.medium },
  // Klartext: Ausgefallen bleibt lesbar und wirkt nicht abgeschaltet (Daria, 2026-11-29: „wirkt so als könnte man das
  // nicht drücken“): Zahl in Tinte, Ring 1,5, Schraffur deutlich
  calNumMissed: appLook.isKlartext ? { color: color.text.primary, fontFamily: font.medium } : { color: color.text.secondary, opacity: 0.6 },
  calDayMissed: appLook.isKlartext ? { borderWidth: 1.5, borderColor: color.text.primary } : {},
  // Kalender in Stufen (Daria, 2026-11-28)
  growBox: { overflow: 'hidden' },
  // Desktop: Kater, Monat und nächste Tage untereinander in der rechten Spalte
  desktopColumn: { gap: space[16] },
  shortAfterMonth: { marginTop: space[16] },
  growInner: { position: 'absolute', top: 0, left: 0, right: 0 },
  // Klartext: Tage untereinander mit 8 Luft, nach der Legende 16 (Daria, 2026-11-30: „nicht genug space“)
  // Drei Kacheln nebeneinander, gleich breit (Daria, 2026-12-01: kurze Liste und Liste des Tages sahen sich zu ähnlich)
  shortBox: { gap: space[8], marginTop: appLook.isKlartext ? space[8] : 0 },
  short: { flexDirection: 'row', gap: space[8] },
  shortStacked: { flexDirection: 'column' },
  shortTileStacked: { flex: 0, flexBasis: 'auto' },
  // Name und Datum immer in einer Zeile: Wird es eng, kürzt sich der Name, das Datum bleibt ganz (Daria, 2026-12-02:
  // „Tomorrow - truncate“)
  shortHead: { flexDirection: 'row', alignItems: 'baseline', columnGap: space[6] },
  shortHeadName: { flexShrink: 1, minWidth: 0 },
  shortHeadDate: { flexShrink: 0 },
  shortNote: { ...text.small, color: color.text.secondary },
  // Kater über dem Kalender in den Stufen: Luft bis zur Woche
  stageKater: { marginBottom: space[24] },
  shortTile: { flex: 1, flexBasis: 0, minWidth: 0, borderRadius: radius.md, paddingHorizontal: space[12], paddingVertical: space[12], gap: space[2] },
  // Klartext: keine grauen Flächen, die Kachel liegt weiß auf dem Grund (Daria, 2026-11-29: „Keine grauen Objekte“)
  shortTileOff: appLook.isKlartext ? { backgroundColor: color.bg.surface } : { backgroundColor: color.routine.day },
  // Gewählt: in Klartext der Marker (Daria, 2026-11-29: „Highlight statt Pille“), sonst ein Rahmen in Tinte
  shortTileOn: appLook.isKlartext
    ? { backgroundColor: color.nav.selectedFill, borderTopLeftRadius: 3, borderTopRightRadius: 6, borderBottomRightRadius: 4, borderBottomLeftRadius: 7 }
    : { backgroundColor: color.routine.day, borderWidth: 1.5, borderColor: color.text.primary, paddingHorizontal: space[12] - 1.5, paddingVertical: space[12] - 1.5 },
  shortLabel: { ...text.label, color: color.text.primary },
  // In der Kachel eine Stufe kleiner, damit das Datum in derselben Zeile steht
  shortLabelTile: { ...text.bodySm, fontFamily: font.medium },
  shortDate: { ...text.small, color: color.text.secondary },
  shortItems: { marginTop: space[6], gap: space[2] },
  shortText: { ...text.small, color: color.text.primary },
  shortEmpty: { color: color.text.secondary },
  // Auf dem Marker steht Tinte, auch bei Nacht (Daria, 2026-12-01: „Gern schwarze Schrift“)
  shortTextOn: { color: color.nav.onMarker ?? color.text.primary },
  // Pille zum Schieben: breite Fläche zum Greifen, im Browser ohne Textauswahl und ohne Scrollen
  // Pille zum Schieben: breite Fläche zum Greifen, im Browser ohne Textauswahl und ohne Scrollen. Sie liegt auf einer
  // gestrichelten Linie über die ganze Breite statt über vier Punkten (Daria, 2026-11-28)
  handle: { justifyContent: 'center', paddingTop: space[16], paddingBottom: space[12], userSelect: 'none', touchAction: 'none', cursor: 'grab' } as object,
  handleLine: { alignSelf: 'stretch' },
  handleBarGap: { position: 'absolute', alignSelf: 'center', paddingHorizontal: space[8], backgroundColor: color.bg.screen, ...groundStyle },
  // In Schriftfarbe (Daria, 2026-11-28: „Schiebepille in schwarz, also in Font Color“)
  handleBar: { width: 44, height: 5, borderRadius: 3, backgroundColor: color.text.primary },
  handleBarHeld: { width: 48, height: 7, borderRadius: 4 },
}));

/** Tagesstapel (Daria, 2026-11-28) */
export const stackStyles = themed(() => StyleSheet.create({
  wrap: { gap: space[8] },
  // Tageszeile mit Punkten und Stapel: etwas mehr Luft (Daria, 2026-11-28: „Slightly more space would be nice“)
  dayWrap: { gap: space[16] },
  // Nach Typ: Überschrift mit Farbpunkt und Anzahl über jedem Stapel (Daria, 2026-11-28)
  // Maria, 2026-12-21 („weniger gedrängt“): Kopf und Karten 16 auseinander statt 8, Punkt und Name 12 statt 8
  group: { gap: space[16], marginBottom: space[8] },
  // Unter der Stapelzeile 16 mehr bis zur Karte (Maria, 2026-12-21, Pin „Hier noch mehr Space“): Der Abstand im
  // Stapel selbst (`wrap`, 8) gilt auch für „Auffächern“ darunter und bleibt
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: space[12], marginBottom: space[16] },
  // Klartext: Farbpunkt mit Linie in Tinte wie die Icons (Daria, 02.12.2026: „need black stroke“)
  groupDot: { width: 10, height: 10, borderRadius: 5, ...(shapes.inkOutline ? { borderWidth: stroke.primary, borderColor: color.text.primary } : null) },
  groupName: { ...text.label, color: color.text.primary },
  // Platz für Neigung und Bogen, ohne dass etwas abgeschnitten wird
  stack: { position: 'relative', overflow: 'visible' },
  // Kräftiger Schatten unter jeder Karte, auch aufgefächert (Daria, 2026-11-28: „Mehr Schatten“). Auf hellem Grund
  // (Mono) nur ein Hauch, sonst wirkt er schmutzig (Daria, 2026-11-28: „Schatten zu aggressiv“).
  slot: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    borderRadius: radius.md,
    userSelect: 'none',
    // Auf hellem Grund feine Linie statt Schatten (Daria, 2026-11-28: „Alternative zum Schatten?“)
    // Klartext: ohne Schatten und ohne Rand, die Karte zeichnet ihren Rahmen selbst (2026-11-29)
    ...(appLook.isKlartext
      ? null
      : appLook.handDrawn
      ? { shadowColor: color.shade.black, shadowOpacity: 0.42, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } }
      : { borderWidth: stroke.thin, borderColor: color.text.primary }),
  },
  cover: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: radius.md },
  // Mono: Rand der Karten hinter der vordersten in zurückgenommener Tinte (Daria, 2026-11-28: „den Schwarzton der
  // Karten, die nicht oben liegen, pauschal auf 85 % setzen“). Nur ohne Handzeichnung angewendet, siehe stack.tsx
  slotBehind: { borderColor: withAlpha(color.text.primary, emphasis.humble) },
  // Mehr Luft zwischen Stapel und „Auffächern“ (Maria, 2026-12-22, Pin: „Mehr Luft“)
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[8], marginTop: space[16] },
  // Leerer Tag: Satz und darunter der Knopf zum Anlegen, linksbündig
  empty: { alignItems: 'flex-start', gap: space[16] },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: space[6], paddingVertical: space[6] },
  toggleText: { ...text.bodySm, color: color.text.secondary },
  count: { ...text.bodySm, color: color.text.secondary, fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.7 },
  head: { gap: space[8] },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  // Datum mittig zwischen den Pfeilen (Daria, 2026-11-28: „Center the date“)
  day: { ...text.settingsHeading, color: color.text.primary, flex: 1, textAlign: 'center' },
  arrow: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: color.bg.surface },
  arrowOff: { opacity: 0.3 },
  // Desktop: Kopf wie im Monat (monthWide.tsx), Datum links, Pfeile ohne Fläche daneben
  headWide: { flexDirection: 'row', alignItems: 'center', gap: space[16] },
  dayWide: { ...text.pageTitle, color: color.text.primary },
  // Eine Linie für alles Umrandete: in Klartext 1,5 pt in Tinte wie Knöpfe und Felder (Daria, 2026-11-29)
  arrowWide: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: appLook.isKlartext ? stroke.primary : stroke.thin, borderColor: appLook.isKlartext ? color.text.primary : color.line.hairline, ...(shapes.outlined ? null : { borderWidth: 0, backgroundColor: shapes.fill }) },
  flex: { flex: 1 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: space[6] },
  // Klartext: Punkte mit Linie, sonst stünde auf Weiß nur der eine schwarze Balken (Daria, 2026-11-29)
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.bg.surface, ...(shapes.inkOutline ? { borderWidth: stroke.primary, borderColor: color.text.primary, backgroundColor: 'transparent' } : null) },
  dotOn: { width: 20, backgroundColor: color.text.primary },
}));

import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';

import { Button } from '@kiezcoins/ui/components/Button';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Text } from '@kiezcoins/ui/components/T';
import { HandButton } from './routine/cards';
import { EditButton, ManageButton, resolveActions } from '@kiezcoins/ui/components/ActionMenu';
import { showcaseEventMenu } from '@kiezcoins/ui/lib/actions';
import { addToMyCalendar } from '@kiezcoins/daten/data/calendar';
import {
  asSingleEvent,
  cancelEvent,
  deleteEvent,
  eventSaveCount,
  eventWhen,
  likedEvents,
  likeEvent,
  rememberLike,
  saveEvent,
  type ShowcaseEvent,
} from '../data/showcase';
import { t } from '@kiezcoins/sprache/texts';
import { themed, color, radius, size, space, text } from '@kiezcoins/ui/theme/tokens';

/**
 * Termin aus einem Schaufenster (Daria, 2026-11-10): „Speichern“ legt ihn in Routine ab, „In meine anderen Kalender“
 * gibt eine Kalenderdatei. Das Team sieht, wie viele ihn gespeichert haben (ohne Namen), und kann ihn absagen.
 */
export function ShowcaseEventCard({
  event: e,
  showcase,
  team = false,
  onChanged,
  onEdit,
  compact = false,
}: {
  event: ShowcaseEvent;
  /**
   * Karte in der Reihe „Termine“ im Schaufenster (Daria, 2026-11-17): Papier mit Schrift in Tinte, Datum wie mit
   * Textmarker hervorgehoben, Knöpfe mit handgezeichnetem Rand wie in Routine.
   */
  compact?: boolean;
  /** Name des Schaufensters, z. B. in Routine */
  showcase?: string;
  team?: boolean;
  onChanged?: () => void;
  /** Fürs Team: „Bearbeiten“ im Menü an der Karte (Daria, 01.12.2026; „Bearbeiten“ wie an Posts und Routine-Karten) */
  onEdit?: () => void;
}) {
  const [saved, setSaved] = useState(e.saved);
  const [busy, setBusy] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => setSaved(e.saved), [e.saved]);
  // Herz: einfacher Zähler, das Gerät merkt sich, ob es geliked hat (Daria, 2026-11-10)
  const [liked, setLiked] = useState(false);
  const [likes, setLikes] = useState(e.likes);
  useEffect(() => setLikes(e.likes), [e.likes]);
  useEffect(() => {
    likedEvents().then((set) => setLiked(set.has(e.id)));
  }, [e.id]);

  const like = async () => {
    const on = !liked;
    setLiked(on);
    setLikes((n) => Math.max(0, n + (on ? 1 : -1)));
    const count = await likeEvent(e.id, on);
    if (count === null) {
      setLiked(!on);
      setLikes((n) => Math.max(0, n + (on ? -1 : 1)));
      return;
    }
    setLikes(count);
    rememberLike(e.id, on);
  };
  useEffect(() => {
    if (team) eventSaveCount(e.id).then(setCount);
  }, [team, e.id]);

  const when = eventWhen(e);
  const past = new Date(e.endsAt ?? e.startsAt).getTime() < Date.now();

  const toggle = async () => {
    setBusy(true);
    const ok = await saveEvent(e.id, !saved);
    setBusy(false);
    if (ok) {
      setSaved(!saved);
      onChanged?.();
    }
  };

  const toCalendar = async () => {
    const ok = await addToMyCalendar(asSingleEvent(e, showcase));
    if (!ok) Alert.alert(t('Hat nicht geklappt'), t('Der Kalender ließ sich gerade nicht öffnen.'));
  };

  const cancel = () =>
    Alert.alert(t('Termin absagen?'), t('Alle, die „{title}“ gespeichert haben, sehen die Absage in Routine.', { title: e.title }), [
      { text: t('Abbrechen'), style: 'cancel' },
      { text: t('Absagen'), style: 'destructive', onPress: () => cancelEvent(e.id).then((ok) => ok && onChanged?.()) },
    ]);

  const remove = () =>
    Alert.alert(t('Termin löschen?'), t('„{title}“ verschwindet aus dem Schaufenster und bei allen, die ihn gespeichert haben.', { title: e.title }), [
      { text: t('Abbrechen'), style: 'cancel' },
      { text: t('Löschen'), style: 'destructive', onPress: () => deleteEvent(e.id).then((ok) => ok && onChanged?.()) },
    ]);
  // Drei Punkte an der Karte (Daria, 01.12.2026): Bearbeitet wird dort, wo der Termin steht
  // Absagen gehört zum Team wie Bearbeiten und Löschen, deshalb ins Menü statt als Link unter die Karte, wo es wie
  // eine Aktion für alle aussah (Daria, 01.12.2026: „Bin ich Autorin oder wieso kann ich den absagen?“)
  // Bearbeiten ist der Stift daneben, nicht noch einmal im Menü (Regel für Stift und Punkte, Daria, 01.12.2026)
  const menu = team ? resolveActions(showcaseEventMenu({ cancelled: !!e.cancelled, past }), { cancel, delete: remove }) : [];

  // Innenabstand wächst mit der Karte: 20 bis 280 px Breite, 24 ab 400 px, dazwischen gleitend. Am Desktop stehen die
  // Karten zu zweit gut 400 px breit (Daria, 01.12.2026: „Bisschen Padding“; Regel aus dem Desktop-Layout-Thread:
  // Innenabstand gibt nach, der Inhalt nie).
  const [cardWidth, setCardWidth] = useState(0);
  const pad = Math.round(space[20] + (space[24] - space[20]) * Math.min(1, Math.max(0, (cardWidth - 280) / 120)));

  if (compact) {
    const ink = color.showcaseCards.ink;
    // Zweitrangiger Knopf mit Rand und Schrift in Tinte, gemerkt mit Haken (Daria, 2026-11-17: keine schwarzen Knöpfe
    // auf den Karten)
    const saveButton =
      !e.cancelled && !past ? (
        <HandButton label={saved ? 'Gemerkt' : 'Merken'} icon={saved ? 'check' : undefined} tone={color.showcaseCards.secondaryOnCard} disabled={busy} onPress={toggle} />
      ) : null;
    // Ab 360 px Kartenbreite steht „Merken“ neben dem Datum. Schmaler bräche das Datum um, dann bleibt es unten beim Herz.
    const saveOnTop = cardWidth >= 360;
    return (
      <View style={[styles.compact, e.cancelled && styles.compactCancelled]} onLayout={(ev) => setCardWidth(ev.nativeEvent.layout.width)}>
        {e.image ? <Image source={e.image} style={styles.compactImage} contentFit="cover" /> : null}
        <View style={[styles.compactBody, { padding: pad }]}>
          {/* Drei Gruppen mit 16 px Abstand (Daria, 01.12.2026: „fehlende Gaps, fehlende Gruppierung“): wann, was und wo;
              die Beschreibung; was man mit dem Termin tun kann. Innerhalb einer Gruppe stehen die Zeilen enger. */}
          <View style={styles.compactGroup}>
            {/* Kopfzeile: Datum links, „Merken“ rechts daneben (Daria, 01.12.2026: „wäre es nicht sinnvoll ‚merken‘ hier
                zu platzieren?“): Gemerkt wird das Datum, und die Karte wird kürzer. Fürs Team danach die drei Punkte. */}
            <View style={styles.compactHead}>
              <View style={styles.compactDate}>
                {/* Hervorgehoben wird der Text, nicht der Kasten: Bricht das Datum um, liegt der Marker je Zeile nur hinter
                    den Wörtern (Daria, 01.12.2026: „Text highlighten, nicht die Box!“) */}
                <Text style={styles.dateText}>
                  <Text style={styles.dateMark}>{e.cancelled ? t('Abgesagt') : when}</Text>
                </Text>
              </View>
              {saveOnTop ? saveButton : null}
              {team && (onEdit || menu.length) ? (
                <View style={styles.compactTools}>
                  {onEdit ? <EditButton ink={color.showcaseCards.ink} label="Termin bearbeiten" onPress={onEdit} /> : null}
                  {menu.length ? <ManageButton dots={color.showcaseCards.ink} items={menu} label="Mehr zu diesem Termin" /> : null}
                </View>
              ) : null}
            </View>
            <View style={styles.compactWhat}>
              <Text noTranslate style={[styles.compactTitle, e.cancelled && styles.struck]} numberOfLines={3}>
                {e.title}
              </Text>
              {e.location ? (
                <Text noTranslate selectable style={styles.compactSub}>
                  {e.location}
                </Text>
              ) : null}
            </View>
          </View>
          {e.body ? (
            <Text noTranslate style={styles.compactText} numberOfLines={4}>
              {e.body}
            </Text>
          ) : null}
          <View style={styles.compactGroup}>
            {team && count !== null ? (
              <Text style={styles.compactSub}>
                {count === 1 ? t('1 Mensch hat den Termin gespeichert.') : t('{n} Menschen haben den Termin gespeichert.', { n: count })}
              </Text>
            ) : null}
            {saveOnTop || !saveButton ? null : <View style={styles.compactSave}>{saveButton}</View>}
            {/* Kalender-Link links, Herz rechts auf derselben Zeile statt allein darunter (Daria, 01.12.2026: „Heart“) */}
            <View style={styles.compactActions}>
              {!e.cancelled && !past ? (
                <Pressable onPress={toCalendar} hitSlop={6} accessibilityRole="button" style={styles.shrink}>
                  <Text style={styles.compactLink}>In meine anderen Kalender</Text>
                </Pressable>
              ) : null}
              <View style={styles.flex} />
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: liked, disabled: e.cancelled }}
                accessibilityLabel={likes ? t('Gefällt mir, {likeCount} Likes', { likeCount: likes }) : t('Gefällt mir')}
                disabled={e.cancelled}
                onPress={like}
                hitSlop={8}
                style={({ pressed }) => [styles.like, pressed && styles.pressed]}
              >
                <Icon name="heart" size={size.icon} color={liked ? color.accent.affection : ink} />
                {likes > 0 ? <Text style={[styles.likeCount, { color: ink }]}>{likes}</Text> : null}
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      {e.image ? <Image source={e.image} style={styles.image} contentFit="cover" /> : null}
      <View style={styles.body}>
        <Text style={[styles.kicker, e.cancelled && styles.kickerCancelled]}>{e.cancelled ? 'Abgesagt' : 'Termin'}</Text>
        <Text noTranslate style={[styles.title, e.cancelled && styles.struck]}>
          {e.title}
        </Text>
        <Text style={styles.sub}>{showcase ? `${when} · ${showcase}` : when}</Text>
        {e.location ? (
          <Text noTranslate style={styles.sub}>
            {e.location}
          </Text>
        ) : null}
        {e.body ? (
          <Text noTranslate style={styles.text}>
            {e.body}
          </Text>
        ) : null}
        {team && count !== null ? (
          <Text style={styles.sub}>{count === 1 ? t('1 Mensch hat den Termin gespeichert.') : t('{n} Menschen haben den Termin gespeichert.', { n: count })}</Text>
        ) : null}
      </View>
      <View style={styles.likeRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: liked, disabled: e.cancelled }}
          accessibilityLabel={likes ? t('Gefällt mir, {likeCount} Likes', { likeCount: likes }) : t('Gefällt mir')}
          disabled={e.cancelled}
          onPress={like}
          hitSlop={8}
          style={({ pressed }) => [styles.like, pressed && styles.pressed]}
        >
          <Icon name="heart" size={size.icon} color={liked ? color.accent.affection : color.text.primary} />
          {likes > 0 ? <Text style={styles.likeCount}>{likes}</Text> : null}
        </Pressable>
      </View>
      {!e.cancelled && !past ? (
        <View style={styles.actions}>
          <Button label={saved ? 'Gespeichert' : 'Speichern'} variant="secondary" icon={saved ? 'check' : undefined} busy={busy} onPress={toggle} />
          <Button label="In meine anderen Kalender" variant="ghost" onPress={toCalendar} />
          {team ? (
            <Pressable onPress={cancel} hitSlop={8} accessibilityRole="button" style={styles.cancel}>
              <Text style={styles.cancelText}>Termin absagen</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  // Wenig Rundung wie die Posts im Feed (Daria, 2026-11-10)
  card: { borderRadius: radius.post, backgroundColor: color.bg.surface, overflow: 'hidden' },
  image: { width: '100%', aspectRatio: 16 / 9 },
  body: { gap: space[4], padding: space[16], paddingBottom: space[12] },
  kicker: { ...text.captionStrong, color: color.accent.primary },
  kickerCancelled: { color: color.accent.error },
  title: { ...text.cardTitle, color: color.text.primary },
  struck: { textDecorationLine: 'line-through', color: color.text.secondary },
  sub: { ...text.caption, color: color.text.secondary },
  text: { ...text.body, color: color.text.primary, marginTop: space[4] },
  likeRow: { flexDirection: 'row', paddingHorizontal: space[16], paddingBottom: space[12] },
  like: { flexDirection: 'row', alignItems: 'center', gap: space[6] },
  pressed: { opacity: 0.6 },
  likeCount: { ...text.label, color: color.text.primary },
  actions: { gap: space[8], paddingHorizontal: space[16], paddingBottom: space[16] },
  cancel: { alignSelf: 'center', paddingVertical: space[4] },
  cancelText: { ...text.caption, color: color.text.secondary, textDecorationLine: 'underline' },
  compact: { flex: 1, borderRadius: radius.md, backgroundColor: color.showcaseCards.card, overflow: 'hidden' },
  compactCancelled: { opacity: 0.7 },
  compactImage: { width: '100%', aspectRatio: 16 / 9 },
  // Mehr Luft und etwas größere Schrift (Daria, 2026-11-17)
  compactBody: { gap: space[16], padding: space[20] },
  compactGroup: { gap: space[8] },
  // Titel und Ort gehören zusammen: enger als die Gruppe
  compactWhat: { gap: space[2] },
  // Datum wie mit Textmarker hervorgehoben, nicht als Knopf (Daria, 2026-11-17)
  dateText: { ...text.body, color: color.showcaseCards.ink },
  // Im Browser trägt jede Zeile ihren eigenen Rand und ihre Ecken (box-decoration-break), in der App liegt die Farbe
  // ohne Rand hinter den Wörtern
  dateMark: {
    backgroundColor: color.showcaseCards.highlight,
    ...(Platform.OS === 'web' ? ({ paddingHorizontal: space[4], borderRadius: 2, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' } as object) : null),
  },
  compactTitle: { ...text.cardTitle, color: color.showcaseCards.ink },
  compactSub: { ...text.body, color: color.showcaseCards.inkSoft },
  compactText: { ...text.bodyLarge, color: color.showcaseCards.ink },
  compactActions: { flexDirection: 'row', alignItems: 'center', gap: space[16] },
  compactSave: { flexDirection: 'row' },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  // Punkte rechts auf der Zeile des Datums: Mitte der 34-px-Fläche auf der Mitte der Zeile (21 px), Punkte bündig mit dem Rand
  // Datum, Merken und Punkte auf einer Linie, mittig zueinander. Die Punkte rücken um ihren Rand nach rechts, damit sie
  // bündig mit dem Innenabstand stehen.
  compactHead: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  compactDate: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  compactTools: { flexDirection: 'row', alignItems: 'center', marginRight: -10, marginLeft: -4 },
  compactLink: { ...text.caption, color: color.showcaseCards.inkSoft, textDecorationLine: 'underline', textDecorationColor: color.showcaseCards.underlineOnCard },
}));

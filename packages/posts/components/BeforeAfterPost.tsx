import { useEffect, useRef, useState, type ReactNode } from 'react';
import { GalleryFrame, useGalleryActions, useGalleryFramed, useGalleryPhotoHeight } from './feed/GalleryFrame';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';

import { beforeAfterDuration, formatHoursMinutes, formatRelative } from '../data/format';
import { t } from '@kiezcoins/sprache/texts';
import { editsDirectly, type ImageSource } from '../data/types';
import { usePostEnv } from '../env';

import { themed, color, font, motion, photoTag, radius, size, space, stroke, text, withAlpha, groundStyle } from '@kiezcoins/ui/theme/tokens';
import type { ChallengePostProps } from './ChallengePost';
import { Icon, iconEdge } from '@kiezcoins/ui/components/icons/Icon';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { Text } from '@kiezcoins/ui/components/T';
import { FEED_POST_MAX_WIDTH, FEED_INSET } from '@kiezcoins/ui/theme/layout';
import { appLook } from '@kiezcoins/ui/theme/look';
import { useAccentColor } from '@kiezcoins/ui/theme/signal';
import { LikeCount } from './LikeCount';
import { BeforeAfterText } from './WithMentions';
import { PhotoFade } from './PhotoFade';
import { PhotoTag } from './PhotoTag';
import { PostMeta, postPlace } from './PostMeta';
import { PostPressArea } from './feed/PostPressArea';

/** Anteil des Vorher-Fotos an der Höhe: im Ruhezustand 1/3, vergrößert 5/6 (Daria, 23.10.2026) */
const SPLIT = { none: 1 / 3, before: 5 / 6, after: 1 / 6 } as const;
/** Vergrößert wächst die Karte um 25 % */
const GROW = 1.25;

type Focus = keyof typeof SPLIT;

type PairProps = {
  before?: ImageSource;
  after?: ImageSource;
  /** Ohne Vorher- bzw. Nachher-Foto: Text auf einer Fläche in der Akzentfarbe (Daria, 2026-11-16) */
  beforeText?: string;
  afterText?: string;
  /** Höhe im Ruhezustand */
  height: number;
  /** Dauer an der Naht, z. B. „2 h 14 min“ */
  duration?: string;
  /** Glasleiste unten im Bild (Look „Kiez“). Verschwindet, solange Vorher vergrößert ist. */
  overlay?: ReactNode;
  /** Langes Drücken öffnet den Beitrag */
  onLongPress?: () => void;
  rounded?: boolean;
  /** Ohne Nachher-Foto: tippen öffnet den Beitrag */
  onPress?: () => void;
};

/**
 * Vorher oben, Nachher unten. Ein Tipp auf eine Hälfte vergrößert sie auf 5/6 der Höhe, die Karte wächst um 25 %.
 * Ein zweiter Tipp stellt zurück. Bewegung „Schranke“.
 */
export function BeforeAfterPair({ before, after, beforeText, afterText, height, duration, overlay, onLongPress, rounded, onPress }: PairProps) {
  const [focus, setFocus] = useState<Focus>('none');
  const split = useRef(new Animated.Value(SPLIT.none)).current;
  const grow = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const easing = Easing.bezier(...motion.barrier.bezier);
    Animated.parallel([
      Animated.timing(split, { toValue: SPLIT[focus], duration: motion.barrier.duration, easing, useNativeDriver: false }),
      Animated.timing(grow, { toValue: focus === 'none' ? 1 : GROW, duration: motion.barrier.duration, easing, useNativeDriver: false }),
    ]).start();
  }, [focus, split, grow]);

  const hasAfter = !!after || !!afterText;
  const single = !hasAfter;
  const cardHeight = Animated.multiply(grow, height);
  const beforeHeight = single ? cardHeight : Animated.multiply(cardHeight, split);
  const tap = (half: Exclude<Focus, 'none'>) => setFocus((f) => (f === 'none' ? half : 'none'));
  const dimBefore = focus === 'after';
  const dimAfter = focus === 'before';

  return (
    <Animated.View style={[styles.pair, rounded && styles.rounded, { height: cardHeight }]}>
      <Animated.View style={[styles.half, { top: 0, height: beforeHeight }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={single ? onPress : () => tap('before')}
          onLongPress={onLongPress}
          delayLongPress={350}
          accessibilityRole="button"
          accessibilityLabel={t('Vorher-Foto')}
          accessibilityHint={single ? t('Öffnet den Beitrag') : t('Tippen vergrößert das Vorher-Foto, noch mal tippen stellt zurück.')}
        >
          {before ? <Image source={before} style={StyleSheet.absoluteFill} contentFit="cover" /> : <TextFace value={beforeText} />}
          {dimBefore ? <View style={styles.dim} /> : null}
          <PhotoTag label="Vorher" style={styles.tag} />
        </Pressable>
      </Animated.View>
      {hasAfter ? (
        <Animated.View style={[styles.half, { top: beforeHeight, bottom: 0 }]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => tap('after')}
            onLongPress={onLongPress}
            delayLongPress={350}
            accessibilityRole="button"
            accessibilityLabel={after ? t('Nachher-Foto') : t('Nachher')}
            accessibilityHint={t('Tippen vergrößert das Nachher-Foto, noch mal tippen stellt zurück.')}
          >
            {after ? <Image source={after} style={StyleSheet.absoluteFill} contentFit="cover" /> : <TextFace value={afterText} />}
            {dimAfter ? <View style={styles.dim} /> : null}
            <PhotoTag label="Nachher" style={styles.tag} />
          </Pressable>
        </Animated.View>
      ) : null}
      {hasAfter ? <Animated.View pointerEvents="none" style={[styles.seam, { top: beforeHeight }]} /> : null}
      {duration ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.duration, single ? styles.durationBottom : { top: beforeHeight }]}
          accessible
          accessibilityLabel={t('Dauer {duration}', { duration })}
        >
          <Icon name="clock-filled" size={12} color={photoTag.durationInk} />
          <Text style={styles.durationText}>{duration}</Text>
        </Animated.View>
      ) : null}
      {overlay ? (
        <View pointerEvents={focus === 'before' ? 'none' : 'box-none'} style={[styles.overlay, !!color.overlay.fade && styles.overlayFaded, focus === 'before' && styles.hidden]}>
          {color.overlay.fade ? <PhotoFade style={styles.fadeUp} /> : null}
          {overlay}
        </View>
      ) : null}
    </Animated.View>
  );
}

/** Hälfte ohne Foto: Text auf der Akzentfarbe des Bereichs, wie ein Textpost (Daria, 2026-11-16) */
function TextFace({ value }: { value?: string }) {
  const bg = useAccentColor();
  return (
    <View style={[styles.face, { backgroundColor: bg }]}>
      {value ? (
        <Text noTranslate style={styles.faceText} numberOfLines={4}>
          {value}
        </Text>
      ) : null}
    </View>
  );
}

/** Feed-Karte eines Vorher-Nachher-Beitrags in beiden Looks */
export function BeforeAfterPost(props: ChallengePostProps) {
  return <KiezBeforeAfter {...props} />;
}

function useParts({ challenge }: ChallengePostProps) {
  const ms = beforeAfterDuration(challenge);
  return {
    before: challenge.imageBefore ?? (challenge.imageAfter ? undefined : challenge.image),
    after: challenge.imageAfter,
    // Ohne #vorher-Text bleibt die Fläche leer; die Überschrift steht ohnehin in der Leiste unten
    beforeText: challenge.beforeText?.trim() || undefined,
    // Nachher ohne Foto: nur nach dem Abschließen und mit Text
    afterText: challenge.finishedAt ? challenge.afterText?.trim() || undefined : undefined,
    duration: ms === undefined ? undefined : formatHoursMinutes(ms),
    commentCount: challenge.comments.length,
  };
}

function Actions({ challenge, onPress, onCommentPress, onLike, onManage, end }: ChallengePostProps & { end?: ReactNode }) {
  const env = usePostEnv();
  const share = env.useShareChallenge();
  const canShare = env.useCanShare();
  const commentCount = challenge.comments.length;
  // Im Galerie-Rahmen der Desktop-Wand: Knöpfe in Tinte auf dem Papier, Größe folgt der Bildbreite
  const frameActions = useGalleryActions();
  const actIcon = frameActions?.icon ?? size.icon;
  const actInk = frameActions?.ink ?? color.text.primary;
  const countStyle = frameActions ? [styles.count, { color: frameActions.ink }] : styles.count;
  // Stift, wenn der Knopf ins Formular führt, sonst Zahnrad zu „Meine Posts“ (Daria, 01.12.2026, editsDirectly)
  const edit = editsDirectly(challenge);
  const manage = onManage ? (
    <IconButton
      icon={edit ? 'pencil' : 'settings'}
      iconSize={actIcon}
      iconColor={frameActions?.ink}
      accessibilityLabel={edit ? t('Post bearbeiten') : t('Deine Posts verwalten')}
      onPress={onManage}
      style={{ marginLeft: -iconEdge(edit ? 'pencil' : 'settings', actIcon).left }}
    />
  ) : null;
  return (
    <View style={styles.actions}>
      {/* Kiez-Look: Knöpfe rechtsbündig, Verwalten links (Daria, 2026-11-09) */}
      {(
        <>
          {manage}
          {end}
          <View style={styles.flex} />
        </>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: !!challenge.likedByMe }}
        accessibilityLabel={challenge.likeCount ? t('Gefällt mir, {likeCount} Likes', { likeCount: challenge.likeCount }) : t('Gefällt mir')}
        onPress={onLike}
        style={({ pressed }) => [styles.countAction, pressed && styles.pressed]}
      >
        <Icon name="heart" size={actIcon} color={challenge.likedByMe ? color.accent.affection : actInk} />
      </Pressable>
      <LikeCount challengeId={challenge.id} count={challenge.likeCount} style={[countStyle, styles.likeCount]} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={commentCount ? t('Kommentieren, {commentCount} Kommentare', { commentCount }) : t('Kommentieren')}
        onPress={onCommentPress ?? onPress}
        style={({ pressed }) => [
          styles.countAction,
          !canShare(challenge) && { marginRight: commentCount > 0 ? -space[6] : -iconEdge('comment-filled', actIcon).right },
          pressed && styles.pressed,
        ]}
      >
        <Icon name="comment-filled" size={actIcon} color={actInk} />
        {commentCount > 0 ? <Text style={countStyle}>{commentCount}</Text> : null}
      </Pressable>
      {canShare(challenge) ? (
        // Zahnrad und Teilen enden mit ihrem Icon an der Kante der Karte wie Name und Text (Maria, 2026-12-28)
        <IconButton
          icon="send"
          iconSize={actIcon} iconColor={frameActions?.ink}
          accessibilityLabel={t('Teilen')}
          onPress={() => share(challenge)}
          style={{ marginRight: -iconEdge('send', actIcon).right }}
        />
      ) : null}

    </View>
  );
}

/** Look „Kiez“: Karte 360 hoch mit runden Ecken, Glasleiste mit Titel unten, Text unter den Aktionen */
function KiezBeforeAfter(props: ChallengePostProps) {
  const { challenge, author, distance, onPress } = props;
  const { before, after, beforeText, afterText, duration } = useParts(props);
  const { inset } = usePostEnv();
  const framed = useGalleryFramed();
  const photoHeight = useGalleryPhotoHeight(KIEZ_HEIGHT);
  const overlay = (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('{title} öffnen', { title: challenge.title })}
      style={[styles.info, !!color.overlay.fade && styles.infoFaded]}
    >
      {color.overlay.fade ? null : <BlurView intensity={50} tint="dark" style={StyleSheet.absoluteFill} />}
      <Text style={styles.title} numberOfLines={2}>
        {challenge.title}
      </Text>
    </Pressable>
  );
  return (
    <View style={[styles.post, inset !== undefined && { paddingHorizontal: inset }]}>
      {/* Die ganze Karte öffnet den Post, Knöpfe und Name behalten ihre Aktion (Daria, 2026-12-01) */}
      <PostPressArea onPress={onPress}>
      <GalleryFrame footer={<Actions {...props} />}>
      <BeforeAfterPair
        before={before}
        after={after}
        beforeText={beforeText}
        afterText={afterText}
        height={photoHeight}
        duration={duration}
        overlay={overlay}
        onLongPress={onPress}
        onPress={onPress}
        rounded={!framed}
      />
      </GalleryFrame>
      <PostMeta
        author={author}
        challengeId={challenge.id}
        showcase={challenge.showcase}
        place={postPlace(challenge)}
        time={formatRelative(challenge.createdAt)}
        extra={[distance]}
        nameAtRest
      />
      {challenge.text ? (
        <Pressable onPress={onPress} style={[styles.textBlock, framed && styles.textFlush]}>
          {/* Me-Challenge: #vorher und #nachher zusammen höchstens drei Zeilen (Daria, 2026-11-09) */}
          <BeforeAfterText value={challenge.text} style={styles.body} />
        </Pressable>
      ) : null}
      </PostPressArea>
    </View>
  );
}

/** Höhe der Karte im Look „Kiez“, wie die anderen Beiträge */
const KIEZ_HEIGHT = 360;

const styles = themed(() => StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.9 },
  hidden: { opacity: 0 },
  pair: { overflow: 'hidden', backgroundColor: color.bg.surface },
  rounded: { borderRadius: radius.post },
  half: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  face: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'center', paddingHorizontal: space[24], paddingTop: space[48], paddingBottom: space[24] },
  faceText: { ...text.cardTitle, color: color.text.onAccent },
  dim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: withAlpha(color.shade.black, 0.25) },
  seam: { position: 'absolute', left: 0, right: 0, height: 2, marginTop: -1, backgroundColor: color.bg.screen, ...groundStyle },
  // Marke auf dem Foto (PhotoTag) oben links
  tag: { top: space[12], left: space[12] },
  // Dauer an der Naht, rechts, halb über beiden Fotos
  duration: {
    ...photoTag.duration,
    position: 'absolute',
    right: space[12],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[6],
    zIndex: 2,
  },
  // Ohne Nachher-Foto: oben rechts
  durationBottom: { top: space[12], marginTop: 0 },
  durationText: { ...photoTag.durationLabel, fontVariant: ['tabular-nums'] },
  overlay: { position: 'absolute', left: space[12], right: space[12], bottom: space[12], zIndex: 3 },
  // Mono: bis an den Rand, der Verlauf läuft über der Leiste weich nach oben aus (Daria, 2026-11-25)
  overlayFaded: { left: 0, right: 0, bottom: 0, paddingHorizontal: space[12], paddingTop: space[48], paddingBottom: space[12] },
  fadeUp: { top: 0 },
  infoFaded: { backgroundColor: 'transparent', borderWidth: 0, borderRadius: 0, paddingHorizontal: space[4], paddingVertical: space[4] },
  info: {
    gap: space[6],
    paddingVertical: space[12],
    paddingHorizontal: space[16],
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: color.bg.onPhoto,
    borderWidth: stroke.ultraThin,
    borderColor: color.line.hairline,
  },
  title: { ...text.cardTitle, color: color.text.onPhoto },
  // Look „Kiez“
  // Höchstens so breit wie auf dem größten Handy (FEED_POST_MAX_WIDTH), mittig in der Spalte wie der Umschalter darüber
  // (Daria, 2026-11-29: „wieder nicht klar, wie sich Platz rechts und links verteilt“)
  post: { paddingHorizontal: FEED_INSET, width: '100%', maxWidth: FEED_POST_MAX_WIDTH, alignSelf: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', paddingTop: space[4] },
  // In Mono so groß, dass die Zahl neben den größeren Linien-Icons optisch gleich groß wirkt (Daria, 2026-11-26)
  count: { ...(appLook.isMono ? text.countLarge : text.bodyLarge), color: color.text.primary, fontVariant: ['tabular-nums'] },
  // Zahl der Likes dicht am Herz wie die Zahl am Kommentar; die Tippfläche des Herzens bleibt 44 breit (Daria, 2026-11-26)
  likeCount: { marginLeft: -space[8] },
  countAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[6],
    minHeight: size.touchTarget,
    minWidth: size.touchTarget,
    paddingHorizontal: space[6],
  },
  // Text unter der Karte an ihrer Kante wie Name und Knöpfe (Maria, 2026-12-28)
  textBlock: { paddingBottom: space[8] },
  // Unter einem Abzug bündig mit seiner Kante wie die Zeile darüber (PostMeta)
  textFlush: { paddingHorizontal: 0 },
  body: { ...text.body, color: color.text.secondary },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 54,
    paddingLeft: space[12],
    paddingRight: space[4],
    gap: space[8],
  },
  headWho: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  headTexts: { flexShrink: 1 },
  name: { ...text.bodyStrong, color: color.text.primary },
  place: { ...text.small, color: color.text.primary },
  caption: { paddingHorizontal: space[12], gap: space[4] },
  captionText: { ...text.bodySm, color: color.text.primary },
  captionTitle: { fontFamily: font.semiBold },
  time: { ...text.caption, color: color.text.secondary },
}));

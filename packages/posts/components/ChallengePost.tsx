import { RoutinePill } from './RoutinePill';
import { PlayBadge } from './PlayBadge';
import { videoOf, videoPlayable } from '../data/video';
import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { usePostEnv } from '../env';
import { Text } from '@kiezcoins/ui/components/T';
import { FEED_POST_MAX_WIDTH, FEED_INSET } from '@kiezcoins/ui/theme/layout';
import { useLook, appLook } from '@kiezcoins/ui/theme/look';
import { LikeCount } from './LikeCount';
import { Image } from 'expo-image';
import { BlurView } from 'expo-blur';

import { formatBountyShort, formatRelative, formatRemainingShort } from '../data/format';
import { editsDirectly, isPostOnly, type Challenge, type TextSeries, type User } from '../data/types';
import { themed, color, photoTag, radius, size, space, stroke, text, withAlpha } from '@kiezcoins/ui/theme/tokens';
import { BeforeAfterPair, BeforeAfterPost } from './BeforeAfterPost';
import { weChallengeAfter, joinedIds, maxParticipants, participationText } from '../data/weChallenge';

import { BeforeAfterText, PHOTO_TAG, WithMentions, postText, tagColor, useTagColor } from './WithMentions';
import { BountyBadge, DoneReward } from './Badges';
import { LivingCrystal } from '@kiezcoins/ui/components/icons/Brand';
import { Icon, iconEdge } from '@kiezcoins/ui/components/icons/Icon';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { t } from '@kiezcoins/sprache/texts';
import { PhotoTextOverlay } from './PhotoText';
import { StickerOverlay } from './sticker/StickerLayer';
import type { PlacedSticker } from '../data/stickerPlacement';
import { PostMeta, postPlace } from './PostMeta';
import { SheetPager, isTextPost } from './TextSheets';
import { PostPressArea } from './feed/PostPressArea';
import { RiddleAnswer, RiddleRewardComment } from './feed/RiddleAnswer';
import { GalleryFrame, useGalleryActions, useGalleryFramed, useGalleryPhotoHeight } from './feed/GalleryFrame';

const COMPLETED = new Set(['confirmed', 'payment_open', 'paid_marked', 'paid']);

export type ChallengePostProps = {
  challenge: Challenge;
  author: User;
  /** Entfernung, z. B. „300 m“, wenn Standort und Challenge-Punkt bekannt sind */
  distance?: string;
  onPress: () => void;
  /** Sprechblase: Detail mit den Kommentaren öffnen. Ohne: wie onPress */
  onCommentPress?: () => void;
  onLike: () => void;
  /** Nur bei eigenen Posts: ins Formular oder zu „Meine Posts“ (editsDirectly) */
  onManage?: () => void;
  /** Umhüllt das Herz, z. B. mit dem lila Ring der Tour (TourDemo) */
  wrapLike?: (heart: ReactNode) => ReactNode;
};

/**
 * Figma „ChallengePost“ (Type=Individual|Wave, Completed?), Upgrade „Nachtschicht“:
 * Foto als Karte, Bounty oben rechts, Titel und Autor auf einer Glasleiste unten im Foto.
 */
export const ChallengePost = memo(function ChallengePost(props: ChallengePostProps) {
  useLook();
  if (props.challenge.type === 'before_after') return <BeforeAfterPost {...props} />;
  return <KiezPost {...props} />;
});

/** Look „Kiez“ */
function KiezPost({
  challenge,
  author,
  distance,
  onPress,
  onCommentPress,
  onLike,
  onManage,
  wrapLike = (heart) => heart,
}: ChallengePostProps) {
  const env = usePostEnv();
  const share = env.useShareChallenge();
  const canShare = env.useCanShare();
  const framed = useGalleryFramed();
  // Im Galerie-Rahmen hat das Foto das Format der Blätter, sonst die übliche Höhe
  const photoHeight = useGalleryPhotoHeight(360);
  const isWave = challenge.type === 'wave';
  const completed = COMPLETED.has(challenge.status);
  const closed = challenge.status === 'closed';
  const active = !closed && !completed;
  const image = isWave && completed && challenge.imageAfter ? challenge.imageAfter : challenge.image;
  // Erledigte We-Challenge: Aufgabenfoto als Vorher, Erledigungsfoto als Nachher (Daria, 27.10.2026)
  const after = image ? weChallengeAfter(challenge) : undefined;
  // Ungelöstes Rätsel (Daria, 10.12.2026): Die Frage steht auf einem Blatt, darunter die Eingabe der Lösung. Foto und
  // Text hat die App dann gar nicht, die Datenbank gibt sie erst nach der richtigen Lösung heraus.
  // Gelöst bleibt das Blatt; die Belohnung antwortet als Krabbe unter dem Lösungsfeld (Daria, 12.12.2026)
  const riddleSheet = challenge.riddle && challenge.status !== 'draft' ? challenge.riddle : undefined;
  const lockedRiddle = riddleSheet && !riddleSheet.open ? riddleSheet : undefined;
  const textPages = riddleSheet && !riddleSheet.image ? [riddleSheet.question] : isTextPost(challenge) ? challenge.pages : undefined;
  // Bild: Zeitstempel statt Restzeit, denn ein Bild läuft nicht ab (Daria, 30.10.2026)
  const isPhoto = challenge.type === 'photo';
  // Bild mit Foto: #InDiesemMoment steht unten links auf dem Foto, unter den Knöpfen nur der eigene Text (Daria, 2026-11-09)
  const tagColorHere = useTagColor();
  // Rätsel (Daria, 12.12.2026): kein #InDiesemMoment, das Belohnungsbild sehen nur Lösende, es ist kein Moment im Kiez.
  const tagOnPhoto = isPhoto && !!image && !textPages && !challenge.riddle;
  const body = tagOnPhoto ? (challenge.text?.trim() ?? '') : postText(challenge);
  const state = closed
    ? 'geschlossen'
    : completed
      ? 'erledigt'
      : isPhoto
        ? formatRelative(challenge.createdAt)
        : formatRemainingShort(challenge.deadline).replace('Noch', 'noch');
  const commentCount = challenge.comments.length;

  // Einmal tippen zeigt bei Challenges den Namen unter der Karte. Noch mal tippen (auch doppelt) oder lange drücken öffnet den Post. Ist nichts verborgen, öffnet
  // schon das erste Tippen.
  const hasReveal = !isPostOnly(challenge.type);
  const [who, setWho] = useState(false);
  const whoAnim = useRef(new Animated.Value(0)).current;
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    Animated.spring(whoAnim, { toValue: who ? 1 : 0, friction: 7, tension: 90, useNativeDriver: true }).start();
    clearTimeout(hideTimer.current);
    if (who) hideTimer.current = setTimeout(() => setWho(false), 4000);
    return () => clearTimeout(hideTimer.current);
  }, [who, whoAnim]);
  const tap = () => {
    if (who || !hasReveal) {
      setWho(false);
      onPress();
    } else setWho(true);
  };
  const open = () => {
    setWho(false);
    onPress();
  };

  // Bounty und Edensteine oben rechts auf dem Foto. Erledigt: Haken statt Kristall oder Münze, ohne Verlauf und
  // Bewegung, etwas kleiner (Daria, 2026-11-09). Geschlossen ohne Erledigung: keine Belohnung mehr.
  // Klartext: dieselbe Fläche wie alle Marken auf Fotos (`photoTag`), sonst Blur
  const rewardBlur = image ? (
    <View style={[styles.badgeBlur, photoTag.blur ? null : styles.badgeTag]}>
      {photoTag.blur ? <BlurView intensity={30} tint="dark" style={StyleSheet.absoluteFill} /> : null}
    </View>
  ) : null;
  const rewards = completed ? (
    <>
      {!isWave && challenge.bountyAmount ? (
        <View style={[styles.bounty, styles.rewardDone, image ? styles.onPhoto : styles.plain]}>
          {rewardBlur}
          <DoneReward value={formatBountyShort(challenge.bountyAmount)} accessibilityLabel={t('Coins: {amount} Euro, erledigt', { amount: challenge.bountyAmount })} />
        </View>
      ) : null}
      {challenge.edensteine ? (
        <View style={[styles.bounty, styles.eden, styles.rewardDone, image ? styles.onPhoto : styles.plain]}>
          {rewardBlur}
          <DoneReward value={String(challenge.edensteine)} accessibilityLabel={t('{edensteine} Edensteine, erledigt', { edensteine: challenge.edensteine })} />
        </View>
      ) : null}
    </>
  ) : closed ? null : (
    <>
      {!isWave && challenge.bountyAmount ? (
        <View style={[styles.bounty, image ? styles.onPhoto : styles.plain]}>
          {rewardBlur}
          <BountyBadge amount={challenge.bountyAmount} small />
        </View>
      ) : null}
      {challenge.edensteine ? (
        <View style={[styles.bounty, styles.eden, image ? styles.onPhoto : styles.plain]} accessible accessibilityLabel={t('{edensteine} Edensteine', { edensteine: challenge.edensteine })}>
          {rewardBlur}
          <View style={styles.edenCrystal}>
            <View style={styles.edenCrystalFloat}>
              <LivingCrystal height={40} seed={challenge.id} />
            </View>
          </View>
          <Text style={styles.edenText}>{challenge.edensteine}</Text>
        </View>
      ) : null}
    </>
  );

  // Auf der Karte nur der Titel; Name, Ort und Zeit stehen in der Zeile unter der Karte (PostMeta)
  const infoBar = challenge.title.trim() ? (
    <Text style={styles.title} numberOfLines={2}>
      {challenge.title}
    </Text>
  ) : null;

  // Eine Zeile unter der Karte für wer, wo, wann (Daria, 2026-11-29). Posts zeigen im Ruhezustand den Namen,
  // Challenges den Ort; das erste Tippen zeigt alles.
  const postMeta = (
    <PostMeta
      author={author}
      challengeId={challenge.id}
      showcase={challenge.showcase}
      place={postPlace(challenge)}
      time={state}
      extra={[distance, spotsText(challenge, active)]}
      nameAtRest={isPostOnly(challenge.type)}
      reveal={whoAnim}
      revealed={who}
    />
  );

  // Knöpfe rechtsbündig, Verwalten links (Daria, 2026-11-09). Ohne Foto und ohne Textblätter stehen sie
  // in der grauen Karte (Daria, 2026-11-09).
  const inCard = !image && !textPages && !after;
  // Im Galerie-Rahmen der Desktop-Wand: Knöpfe in Tinte auf dem Papier, Größe folgt der Bildbreite
  const galleryActions = useGalleryActions();
  const frameActions = inCard ? null : galleryActions;
  const actIcon = frameActions?.icon ?? size.icon;
  const actInk = frameActions?.ink ?? color.text.primary;
  const inkText = frameActions ? { color: frameActions.ink } : null;
  // Unter der Karte enden Zahnrad und Teilen mit ihrem Icon an der Kante der Karte, wie Name und Text darunter: Es
  // zählt das Icon, nicht seine Druckfläche (UX_UI_Regeln „Knöpfe ohne Hover“; Maria, 2026-12-28). In der grauen
  // Karte ohne Foto bleibt die Zeile, wie sie ist.
  const manageIcon = editsDirectly(challenge) ? 'pencil' : 'settings';
  const shareable = canShare(challenge);
  const edgeLeft = inCard ? null : { marginLeft: -iconEdge(manageIcon, actIcon).left };
  const edgeRight = inCard ? null : { marginRight: -iconEdge('send', actIcon).right };
  const commentEdge = inCard || shareable ? null : { marginRight: commentCount > 0 ? -space[6] : -iconEdge('comment-filled', actIcon).right };
  const actionsBar = (
    <View style={[styles.actions, inCard && styles.actionsInCard]}>
      <View style={styles.actionsManage}>
        {onManage ? (
          // Stift, wenn der Knopf ins Formular führt, sonst Zahnrad zu „Meine Posts“ (Daria, 01.12.2026, editsDirectly)
          <IconButton
            icon={manageIcon}
            iconSize={actIcon}
            iconColor={frameActions?.ink}
            accessibilityLabel={editsDirectly(challenge) ? t('Post bearbeiten') : t('Deine Posts verwalten')}
            onPress={onManage}
            style={edgeLeft}
          />
        ) : null}
      </View>
      <View style={styles.actionsButtons}>
        {/* Herz mit Anzahl; das Geschenk ist ausgeblendet (Daria, 22.10.2026) */}
        {/* Herz liked, die Zahl daneben zeigt, wer geliked hat (Daria, 2026-11-05) */}
        {wrapLike(
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: !!challenge.likedByMe }}
            accessibilityLabel={challenge.likeCount ? t('Gefällt mir, {likeCount} Likes', { likeCount: challenge.likeCount }) : t('Gefällt mir')}
            onPress={onLike}
            style={({ pressed }) => [styles.countAction, pressed && styles.pressed]}
          >
            <Icon name="heart" size={actIcon} color={challenge.likedByMe ? color.accent.affection : actInk} />
          </Pressable>
        )}
        <LikeCount challengeId={challenge.id} count={challenge.likeCount} style={[styles.count, styles.likeCount, inkText]} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={commentCount ? t('Kommentieren, {commentCount} Kommentare', { commentCount }) : t('Kommentieren')}
          onPress={onCommentPress ?? onPress}
          style={({ pressed }) => [styles.countAction, commentEdge, pressed && styles.pressed]}
        >
          <Icon name="comment-filled" size={actIcon} color={actInk} />
          {commentCount > 0 ? <Text style={[styles.count, inkText]}>{commentCount}</Text> : null}
        </Pressable>
        {shareable ? (
          <IconButton
            icon="send"
            iconSize={actIcon}
            iconColor={frameActions?.ink}
            accessibilityLabel={t('Teilen')}
            onPress={() => share(challenge)}
            style={edgeRight}
          />
        ) : null}
      </View>
    </View>
  );

  // Die ganze Karte öffnet den Post wie das Bild, Knöpfe und Name behalten ihre Aktion (Daria, 2026-12-01)
  return (
    <View style={[styles.post, env.inset !== undefined && { paddingHorizontal: env.inset }]}>
      <PostPressArea onPress={tap}>
      <GalleryFrame footer={inCard ? null : actionsBar}>
      {textPages ? (
        // Post nur mit Text: Blätter zum Wischen. Das erste Tippen zeigt Ort und Zeit unter der Karte, das zweite
        // öffnet den Post (Daria, 2026-11-07)
        <TextCard
          pages={textPages}
          title={riddleSheet ? challenge.title.trim() || t('Rätsel') : challenge.title}
          fontKey={riddleSheet ? riddleSheet.font : challenge.sheetFont}
          series={riddleSheet ? undefined : challenge.series}
          stickers={riddleSheet ? riddleSheet.stickers : challenge.stickers}
          onPress={tap}
        />
      ) : after ? (
        // Erledigte We-Challenge: Bildpaar wie bei der Me-Challenge, Glasleiste unten, Bounty und Edensteine oben rechts
        <View>
          <BeforeAfterPair
            before={image}
            after={after}
            height={photoHeight}
            rounded
            onLongPress={open}
            onPress={open}
            overlay={
              <Pressable
                onPress={open}
                accessibilityRole="button"
                accessibilityLabel={t('{title} öffnen', { title: challenge.title.trim() || t('Foto') })}
                style={[styles.info, color.overlay.fade ? styles.infoFaded : styles.infoOnPhoto]}
              >
                {color.overlay.fade ? null : <BlurView intensity={50} tint="dark" style={StyleSheet.absoluteFill} />}
                {infoBar}
              </Pressable>
            }
          />
          <View pointerEvents="none" style={styles.pairRewards}>
            {rewards}
          </View>
        </View>
      ) : (
        // Die Karte ist die Fläche; tippbar ist der Inhalt. Name und Knöpfe liegen daneben, nicht in der Taste: Im Web
        // darf ein <button> keinen zweiten enthalten (Designprinzipien 2026-11-29, Abweichung 17).
        <View style={[styles.card, framed && styles.squareCard, framed && image ? { height: photoHeight } : null, !image && styles.cardNoPhoto]}>
        <Pressable
          onPress={tap}
          onLongPress={open}
          delayLongPress={350}
          accessibilityRole="button"
          accessibilityLabel={t('{title} öffnen', { title: challenge.title.trim() || t('Foto') })}
          accessibilityHint={hasReveal ? t('Tippe einmal, um den Namen anzuzeigen, oder zweimal oder lange, um den Post zu öffnen.') : undefined}
          accessibilityActions={[{ name: 'activate' }]}
          onAccessibilityAction={open}
          style={({ pressed }) => [styles.cardPress, !image && styles.cardPressNoPhoto, inCard && styles.cardPressWithActions, pressed && styles.pressed]}
        >
          {image ? <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          {/* Erstes Slide ein Video, das noch läuft: Zeichen in der Mitte, abgespielt wird in der Ansicht des Posts */}
          {image && videoPlayable(videoOf(image)) ? <PlayBadge size={48} /> : null}
          {image && challenge.type === 'photo' ? <StickerOverlay stickers={challenge.stickers} /> : null}
          {image && challenge.type === 'photo' ? <PhotoTextOverlay value={challenge.photoText} /> : null}
          {image ? rewards : null}
          {image && closed ? (
            <View style={[styles.waveTag, styles.closedTag]}>
              <Text style={styles.closedText}>Geschlossen</Text>
            </View>
          ) : null}
          {image && isWave ? (
            <View style={styles.waveTag}>
              <Text style={styles.waveText}>Wave</Text>
            </View>
          ) : null}
          {image ? (
            // Auf dem Foto unten links nur, was zum Bild gehört: #InDiesemMoment und der Titel, ohne Fläche mit weichem
            // Schatten (Daria, 2026-11-07). Name, Ort und Zeit stehen unter der Karte (PostMeta, 2026-11-29).
            tagOnPhoto || challenge.title.trim() ? (
              <View pointerEvents="none" style={styles.titleBlock}>
                {tagOnPhoto ? (
                  <Text noTranslate style={[styles.tagOnPhotoText, { color: color.text.photoTag ?? tagColorHere(PHOTO_TAG) }]} numberOfLines={1}>
                    {PHOTO_TAG}
                  </Text>
                ) : null}
                {challenge.title.trim() ? (
                  <Text style={styles.titlePlainOnPhoto} numberOfLines={2}>
                    {challenge.title}
                  </Text>
                ) : null}
              </View>
            ) : null
          ) : (
            // Ohne Foto (Daria, 30.10.2026): keine leere Fläche, Titel und Name links, Belohnung rechts daneben
            <View style={styles.plainRow}>
              <View style={[styles.info, styles.infoPlain, styles.plainInfo]}>
                {closed || isWave ? (
                  <View style={[styles.waveTag, styles.tagInline, closed && styles.closedTag]}>
                    <Text style={closed ? styles.closedText : styles.waveText}>{closed ? 'Geschlossen' : 'Wave'}</Text>
                  </View>
                ) : null}
                {infoBar}
              </View>
              <View style={styles.plainRewards}>{rewards}</View>
            </View>
          )}
        </Pressable>
          {inCard ? <View style={styles.cardActions}>{actionsBar}</View> : null}
        </View>
      )}
      </GalleryFrame>
      {postMeta}
      {riddleSheet?.image ? (
        // Rätsel mit Bild: die Frage ganz, vor dem Lösungsfeld; ohne sie lässt sich nicht raten (Daria, 12.12.2026)
        <Pressable onPress={onPress} style={[styles.textBlock, framed && styles.textFlush, inCard && styles.textBelowCard]}>
          <Text noTranslate style={styles.body}>
            {riddleSheet.question}
          </Text>
        </Pressable>
      ) : null}
      {/* Feld und Blase sind Kästen: Sie stehen an der Kante der Karte, nicht 4 eingerückt wie Text (UX_UI_Regeln
          „Ausrichten“, ein Feld zählt ab seinem Rand; Maria, 2026-12-28: „rechts nicht aligned“) */}
      {lockedRiddle ? <RiddleAnswer challengeId={challenge.id} style={[styles.textBlock, styles.textFlush]} /> : null}
      {riddleSheet?.reward ? (
        <RiddleRewardComment reward={riddleSheet.reward} authorId={challenge.authorId} style={[styles.textBlock, styles.textFlush]} />
      ) : null}
      {body && !textPages && !riddleSheet?.image ? (
        <Pressable onPress={onPress} style={[styles.textBlock, framed && styles.textFlush, inCard && styles.textBelowCard]}>
          {challenge.type === 'individual' ? (
            // We-Challenge: #vorher und #nachher zusammen höchstens drei Zeilen (Daria, 2026-11-09)
            <BeforeAfterText value={body} style={styles.body} />
          ) : (
            // Bild und Text: Vorschau mit zwei Zeilen
            <Text style={styles.body} numberOfLines={2}>
              <WithMentions value={body} />
            </Text>
          )}
        </Pressable>
      ) : null}
      {challenge.routineLabel ? (
        <View style={[styles.textBlock, framed && styles.textFlush, inCard && styles.textBelowCard]}>
          <RoutinePill label={challenge.routineLabel} />
        </View>
      ) : null}
      </PostPressArea>
    </View>
  );
}

/** Mehrere Personen: „2 von 5 dabei“, solange die Challenge läuft (Daria, 27.10.2026) */
function spotsText(c: Challenge, active: boolean): string {
  if (!active || c.type !== 'individual') return '';
  return participationText(maxParticipants(c), c.joinMode, joinedIds(c).length);
}

/** Blätter eines Posts nur mit Text im Feed: so breit wie die Karte. Tippen öffnet den Post, Wischen blättert. */
function TextCard({
  pages,
  title,
  fontKey,
  onPress,
  square,
  series,
  stickers,
}: {
  pages: string[];
  title?: string;
  fontKey?: string;
  onPress: () => void;
  square?: boolean;
  /** Teil eines langen Textes (data/textParts.ts) */
  series?: TextSeries;
  /** Sticker auf dem ersten Blatt, z. B. auf dem Rätselblatt (Daria, 12.12.2026) */
  stickers?: PlacedSticker[];
}) {
  const [w, setW] = useState(0);
  const framed = useGalleryFramed();
  // Hebt sich das Blatt nicht vom Grund ab (Klartext: beide im hellen Weißton), steht der Text auf der Fläche der
  // Karte, wie die Fotos (Daria, 2026-11-29). Im Rahmen trägt der Abzug die Fläche, das Blatt bleibt durchsichtig.
  const paper = framed ? 'transparent' : color.sheet.paper === color.bg.screen ? color.bg.surface : undefined;
  return (
    <View onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={t('{title} öffnen', { title: title?.trim() || t('Text') })}
        style={({ pressed }) => [square || framed ? null : styles.textCard, pressed && styles.pressed]}
      >
        {w ? <SheetPager pages={pages} title={title} width={w} fontKey={fontKey} paper={paper} series={series} stickers={stickers} /> : null}
      </Pressable>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  // Höchstens so breit wie auf dem größten Handy (FEED_POST_MAX_WIDTH), mittig in der Spalte wie der Umschalter darüber
  // (Daria, 2026-11-29: „wieder nicht klar, wie sich Platz rechts und links verteilt“)
  post: { paddingHorizontal: FEED_INSET, width: '100%', maxWidth: FEED_POST_MAX_WIDTH, alignSelf: 'center' },
  // Blätter und Karten mit kleiner Rundung (Daria, 07.11.2026)
  textCard: { borderRadius: radius.post, overflow: 'hidden' },
  // Im Galerie-Rahmen der Desktop-Wand sind die Bilder eckig
  squareCard: { borderRadius: 0 },
  card: {
    height: 360,
    borderRadius: radius.post,
    overflow: 'hidden',
    backgroundColor: color.bg.surface,
    // Ohne Rand um die Karte, nur die Rundung bleibt (Daria, 2026-11-07)
  },
  // Glasleiste mit Abstand zum Kartenrand (Daria, 22.10.2026)
  cardPress: { flexGrow: 1, justifyContent: 'flex-end', padding: space[12] },
  cardPressNoPhoto: { justifyContent: 'center' },
  cardPressWithActions: { paddingBottom: 0 },
  cardActions: { paddingHorizontal: space[12], paddingBottom: space[12] },
  // Ohne Foto: so hoch wie der Inhalt (Daria, 30.10.2026)
  cardNoPhoto: { height: 'auto', justifyContent: 'center' },
  plainRow: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  plainInfo: { flex: 1, alignItems: 'flex-start' },
  plainRewards: { alignItems: 'flex-end', gap: space[8] },
  tagInline: { position: 'relative', top: 0, left: 0, marginBottom: space[4] },
  eden: { flexDirection: 'row', alignItems: 'center', gap: space[6] },
  // Ein großer Edenstein, der oben und unten über das Badge ragt
  edenCrystal: { width: 22, height: 20, alignItems: 'center' },
  edenCrystalFloat: { position: 'absolute', top: (20 - 40) / 2 },
  edenText: { ...text.metricSm, color: color.accent.confirmation },
  // Erledigt: Pille etwas kleiner
  rewardDone: { paddingVertical: space[2], paddingLeft: space[8], paddingRight: space[8] },
  pressed: { opacity: 0.9 },
  // Bounty rechts oben, Hinweise wie „Geschlossen“ links (Daria, 22.10.2026)
  bounty: {
    position: 'absolute',
    top: space[12],
    right: space[12],
    paddingVertical: space[4],
    paddingLeft: space[8],
    paddingRight: space[12],
  },
  // Auf dem Foto: wenig Farbe, viel Unschärfe, ohne Rand. Ohne Foto: gar keine Fläche (Daria, 22.10.2026).
  // Die Unschärfe liegt in einer eigenen Ebene, damit der Edenstein über das Badge ragen darf.
  onPhoto: {},
  badgeBlur: {
    position: 'absolute', top: 0, right: 0, bottom: 0, left: 0,
    borderRadius: radius.full,
    overflow: 'hidden',
    backgroundColor: color.overlay.light,
  },
  // Ohne Foto: im Fluss rechts neben dem Titel statt absolut oben rechts
  plain: { paddingLeft: 0, paddingRight: 0, position: 'relative', top: 0, right: 0 },
  // Marke auf dem Foto: Form, Fläche und Schrift aus `photoTag` (2026-11-29)
  waveTag: { ...photoTag.box, position: 'absolute', top: space[12], left: space[12] },
  waveText: photoTag.label,
  // Fläche unter Bounty und Edensteinen in Klartext: wie die Marken
  badgeTag: { ...photoTag.box, backgroundColor: photoTag.box.backgroundColor, padding: 0, paddingTop: 0, paddingBottom: 0, paddingHorizontal: 0 },
  closedTag: {},
  closedText: { ...text.caption, color: color.text.secondary },
  // Verwalten bleibt immer ganz sichtbar links, die Knöpfe stehen rechtsbündig (Daria, 2026-11-09)
  actionsManage: { flexDirection: 'row', alignItems: 'center', gap: space[8], flexShrink: 0, marginRight: space[8] },
  // In der grauen Karte: ohne eigenen Seitenabstand, die Karte hat schon 12 pt
  actionsInCard: { paddingHorizontal: 0 },
  commentAction: { flexDirection: 'row', alignItems: 'center', paddingRight: space[8] },
  commentIcon: { width: size.touchTarget, height: size.touchTarget, alignItems: 'center', justifyContent: 'center' },
  manage: {
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: space[12],
    borderRadius: radius.full,
    borderWidth: stroke.thin,
    borderColor: color.line.hairline,
  },
  manageText: { ...text.caption, color: color.text.primary },
  // Über dem Bildpaar: Bounty und Edensteine liegen über beiden Fotos, ohne Tipps abzufangen
  pairRewards: { position: 'absolute', top: 0, right: 0, left: 0, height: 64, zIndex: 4 },
  info: {
    gap: space[6],
    paddingVertical: space[12],
    paddingHorizontal: space[16],
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  infoOnPhoto: {
    backgroundColor: color.overlay.soft,
    borderWidth: stroke.ultraThin,
    borderColor: color.line.hairline,
  },
  // Mono: keine Glasleiste, Text direkt auf dem Verlauf (PhotoFade)
  infoFaded: { paddingHorizontal: space[4], paddingBottom: space[4], paddingTop: 0, borderRadius: 0, overflow: 'visible' },
  infoPlain: { paddingHorizontal: space[4] },
  // Wie die Marken im Text: Unbounded in Rosa (color/accent/affection), mit weichem Schatten auf dem Foto (Daria, 2026-11-09)
  tagOnPhotoText: {
    ...text.photoLabel,
    flexShrink: 1,
    color: tagColor(PHOTO_TAG),
    textShadowColor: withAlpha(color.shade.black, 0.55),
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  // Challenge-Titel ohne Fläche unten links, Ort direkt darunter
  titleBlock: { position: 'absolute', left: space[16], right: space[16], bottom: space[16], gap: space[4] },
  titlePlainOnPhoto: {
    ...text.photoTitle,
    color: color.text.onPhoto,
    textShadowColor: withAlpha(color.shade.black, 0.55),
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  title: { ...text.cardTitle, color: color.text.primary },
  actions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: space[4] },
  actionsButtons: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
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
  // Text unter der Karte an ihrer Kante wie Name und Knöpfe (eine Kante je Spalte; Maria, 2026-12-28)
  textBlock: { paddingBottom: space[8] },
  // Unter einem Abzug bündig mit seiner Kante wie die Zeile darüber (PostMeta)
  textFlush: { paddingHorizontal: 0 },
  // Unter der grauen Karte mit den Knöpfen: Abstand wie sonst unter der Knopfzeile
  textBelowCard: { paddingTop: space[12] },
  body: { ...text.body, color: color.text.secondary },
}));

import { useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Image, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Text } from './T';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from './AuthorRow';
import { IconButton } from './IconButton';
import { Icon } from './icons/Icon';
import { loadThread, markRead, refreshUnread, sendMessage, subscribeMessages, type ChatMessage } from '../data/chat';
import { errorText } from '../data/remote';
import { useChallenge, useStore } from '../data/store';
import type { User } from '../data/types';
import { useFocusColor } from '../theme/signal';
import { themed, color, radius, size, space, stroke, text, groundStyle, emphasis } from '../theme/tokens';
import { localeTag, t } from '../data/texts';
import { useGoBack } from '../lib/goBack';
import { KeyboardArea } from './Keyboard';
import { appLook } from '../theme/look';
import { HandFrame } from './HandFrame';

/**
 * Unterhaltung mit einer Freund:in (Route `chat/[id]`). Eigene Nachrichten rechts in Lila, die der anderen links.
 * Neue Nachrichten kommen in Echtzeit. Beim Öffnen und bei jeder neuen Nachricht gilt alles als gelesen.
 * `embedded`: am Desktop rechts neben der Liste der Chats, ohne Zurück-Pfeil (Daria, 2026-11-28).
 */
export function ChatThreadView({ id, name, embedded = false, onRead }: { id: string; name?: string; embedded?: boolean; onRead?: () => void }) {
  const params = { id, name };
  const router = useRouter();
  const goBack = useGoBack();
  const insets = useSafeAreaInsets();
  const { mode, users, currentUserId: storedId } = useStore();
  const live = mode === 'live';
  // Demo ohne Anmeldung: feste eigene ID, passend zur Chat-Liste
  const currentUserId = storedId || (live ? '' : 'ich');
  const friend: User = users.find((u) => u.id === params.id) ?? {
    id: params.id,
    name: params.name ?? '',
    firstName: params.name ?? '',
  };
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [focused, setFocused] = useState(false);
  // Angetippte Nachrichten zeigen Tag und Uhrzeit statt nur der Uhrzeit (Daria, 2026-11-29)
  const [dated, setDated] = useState<Set<string>>(() => new Set());
  const toggleDate = (id: string) =>
    setDated((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const focusColor = useFocusColor();
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const onReadRef = useRef(onRead);
  onReadRef.current = onRead;

  useEffect(() => {
    if (!currentUserId) return;
    let active = true;
    loadThread(currentUserId, params.id, live)
      .then((list) => active && setMessages(list))
      .catch((error) => {
        if (!active) return;
        setMessages([]);
        Alert.alert('Chat nicht geladen', errorText(error));
      });
    markRead(currentUserId, params.id, live).then(() => {
      refreshUnread(currentUserId, live);
      onReadRef.current?.();
    });
    if (!live) return () => void (active = false);
    const stop = subscribeMessages(
      currentUserId,
      (m) => {
        const mine = m.senderId === currentUserId && m.recipientId === params.id;
        const theirs = m.senderId === params.id && m.recipientId === currentUserId;
        if (!mine && !theirs) return;
        setMessages((list) => (list && !list.some((x) => x.id === m.id) ? [...list, m] : list));
        if (theirs) markRead(currentUserId, params.id, live).then(() => refreshUnread(currentUserId, live));
      },
      `chat-${params.id}`,
    );
    return () => {
      active = false;
      stop();
    };
  }, [currentUserId, params.id, live]);

  const send = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setDraft('');
    try {
      const m = await sendMessage(currentUserId, params.id, body, live);
      setMessages((list) => (list && !list.some((x) => x.id === m.id) ? [...list, m] : list));
    } catch (error) {
      setDraft(body);
      Alert.alert('Nicht gesendet', errorText(error));
    } finally {
      setSending(false);
    }
  };

  // Neueste unten: die Liste steht auf dem Kopf, daher umgekehrte Reihenfolge
  const items = messages ? [...messages].reverse() : [];
  const time = (iso: string) => new Date(iso).toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' });
  // Voll: Wochentag, Datum und Uhrzeit, das Jahr nur bei Nachrichten aus einem anderen Jahr
  const fullDate = (iso: string) => {
    const d = new Date(iso);
    return new Intl.DateTimeFormat(localeTag(), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      ...(d.getFullYear() === new Date().getFullYear() ? null : { year: 'numeric' as const }),
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  };

  return (
    <View style={[styles.screen, { paddingTop: embedded ? 0 : insets.top }]}>
      <View style={[styles.header, embedded && styles.headerEmbedded]}>
        {embedded ? null : <IconButton icon="chevron-left" accessibilityLabel={t('Zurück')} onPress={() => goBack()} />}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Profil von {name}', { name: friend.name })}
          onPress={() => router.push({ pathname: '/user/[id]', params: { id: friend.id } })}
          style={({ pressed }) => [styles.who, pressed && styles.pressed]}
        >
          <Avatar user={friend} diameter={36} />
          <Text noTranslate style={styles.name} numberOfLines={1}>
            {friend.name}
          </Text>
        </Pressable>
      </View>
      <KeyboardArea style={styles.flex}>
        <FlatList
          ref={listRef}
          inverted
          data={items}
          extraData={dated}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.list}
          keyboardDismissMode="interactive"
          ListFooterComponent={
            messages && messages.length === 0 ? (
              <Text style={styles.empty}>{t('Schreibe {name} die erste Nachricht. Nachrichten verschwinden nach einem Monat.', { name: friend.name })}</Text>
            ) : null
          }
          renderItem={({ item }) => {
            const mine = item.senderId === currentUserId;
            const open = dated.has(item.id);
            return (
              <View style={[styles.bubbleRow, mine ? styles.right : styles.left]}>
                <Pressable
                  onPress={() => toggleDate(item.id)}
                  accessibilityRole="button"
                  accessibilityHint={open ? t('Nur Uhrzeit zeigen') : t('Tag und Uhrzeit zeigen')}
                  style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs, item.challengeId ? styles.bubblePost : null, appLook.isKlartext && styles.bubbleDrawn]}
                >
                  {/* Klartext: dieselbe gezeichnete Blase wie Frage und Antwort (Daria, 2026-11-29: „Wieder nicht einheitlich“).
                      Eigene in Tinte, Spitze rechts; fremde weiß mit Linie, Spitze links. */}
                  {appLook.isKlartext ? (
                    <HandFrame fill={mine ? color.text.primary : color.bg.screen} line={color.text.primary} seed={item.id.length} tail={mine ? 'right' : true} />
                  ) : null}
                  {item.challengeId ? <PostCard id={item.challengeId} mine={mine} /> : null}
                  {item.body ? (
                    <Text style={[styles.body, mine ? styles.bodyMine : null, item.challengeId ? styles.inset : null]} selectable>
                      {item.body}
                    </Text>
                  ) : null}
                  <Text style={[styles.time, mine ? styles.timeMine : null, item.challengeId ? styles.inset : null]}>
                    {open ? fullDate(item.createdAt) : time(item.createdAt)}
                  </Text>
                </Pressable>
              </View>
            );
          }}
        />
        {/* Aktives Feld mit lila Rand wie alle Eingabefelder (Daria, 2026-11-09) */}
        <View style={[styles.composer, appLook.isMono && styles.composerMono, focused && { borderColor: focusColor }, { marginBottom: Math.max(insets.bottom, space[12]) }]}>
          <TextInput
            style={styles.input}
            value={draft}
            onChangeText={setDraft}
            placeholder={t('Nachricht an {name}', { name: friend.name })}
            placeholderTextColor={color.text.placeholder}
            selectionColor={focusColor}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            multiline
            maxLength={1000}
            accessibilityLabel={t('Nachricht schreiben')}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Senden')}
            onPress={send}
            disabled={!draft.trim() || sending}
            style={({ pressed }) => [styles.send, (!draft.trim() || sending) && (appLook.isMono ? styles.sendOffMono : styles.sendOff), pressed && styles.pressed]}
          >
            <Icon name="submit" size={size.icon * 0.8} color={appLook.isMono && (!draft.trim() || sending) ? color.text.primary : color.text.onAccent} />
          </Pressable>
        </View>
      </KeyboardArea>
    </View>
  );
}

/**
 * Geschickter Post als Karte (Daria, 2026-11-29): Foto, Titel, „Post von …“. Tippen öffnet den Post. Kennt die App
 * den Post nicht (gelöscht, nicht mehr sichtbar oder älter als der geladene Feed), steht das statt der Karte da.
 */
function PostCard({ id, mine }: { id: string; mine: boolean }) {
  const router = useRouter();
  const { challenge, author } = useChallenge(id);
  if (!challenge || challenge.status === 'deleted') {
    return (
      <View style={[styles.post, mine && styles.postMine]}>
        <Text style={[styles.postMeta, styles.postGone]}>{t('Diesen Post gibt es nicht mehr.')}</Text>
      </View>
    );
  }
  const photo = challenge.image ?? challenge.imageAfter ?? challenge.imageBefore;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={t('Post ansehen: {title}', { title: challenge.title })}
      onPress={() => router.push({ pathname: '/challenge/[id]', params: { id } })}
      style={({ pressed }) => [styles.post, mine && styles.postMine, pressed && styles.pressed]}
    >
      {photo ? <Image source={photo} style={styles.postPhoto} accessibilityIgnoresInvertColors /> : null}
      <View style={styles.postText}>
        {challenge.title ? (
          <Text noTranslate style={styles.postTitle} numberOfLines={2}>
            {challenge.title}
          </Text>
        ) : null}
        <Text style={styles.postMeta} numberOfLines={1}>
          {author ? t('Post von {name} · ansehen', { name: author.name }) : t('Post ansehen')}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = themed(() => StyleSheet.create({
  // Geteilter Post im Chat: feste Breite wie eine Vorschaukarte, damit Foto und Text unabhängig von der Länge gleich aussehen; höchstens 80 % der Spalte
  bubblePost: { width: 260, maxWidth: '80%', paddingTop: space[6], paddingHorizontal: space[6] },
  post: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: color.bg.surface, marginBottom: space[2] },
  // Eigene Blase ist Lila: Karte auf dem Grund der Seite, damit Foto und Schrift ruhig stehen
  postMine: { backgroundColor: color.bg.screen, ...groundStyle },
  postPhoto: { width: '100%', height: 180 },
  postText: { paddingHorizontal: space[12], paddingVertical: space[8], gap: space[2] },
  postTitle: { ...text.cardTitleCompact, color: color.text.primary },
  postMeta: { ...text.small, color: color.text.secondary },
  postGone: { paddingHorizontal: space[12], paddingVertical: space[12] },
  /** Text unter der Karte: wieder so weit eingerückt wie in einer normalen Blase */
  inset: { paddingHorizontal: space[6] },
  screen: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle },
  flex: { flex: 1 },
  headerEmbedded: { paddingHorizontal: space[16], paddingTop: space[16], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line.hairline },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[4], paddingHorizontal: space[8], paddingVertical: space[8] },
  who: { flexDirection: 'row', alignItems: 'center', gap: space[8], flexShrink: 1 },
  pressed: { opacity: 0.7 },
  name: { ...text.cardTitleCompact, color: color.text.primary, flexShrink: 1 },
  list: { paddingHorizontal: space[16], paddingVertical: space[12], gap: space[6] },
  empty: { ...text.body, color: color.text.secondary, textAlign: 'center', paddingVertical: space[32], paddingHorizontal: space[16] },
  bubbleRow: { flexDirection: 'row' },
  left: { justifyContent: 'flex-start' },
  right: { justifyContent: 'flex-end' },
  bubble: { maxWidth: '80%', paddingVertical: space[8], paddingHorizontal: space[12], borderRadius: radius.xl, gap: space[2] },
  bubbleMine: { backgroundColor: color.accent.primary, borderBottomRightRadius: space[4] },
  bubbleTheirs: { backgroundColor: color.bg.surface, borderBottomLeftRadius: space[4] },
  bubbleDrawn: { backgroundColor: 'transparent' },
  body: { ...text.body, color: color.text.primary },
  bodyMine: { color: color.text.onAccent },
  time: { ...text.caption, color: color.text.secondary, alignSelf: 'flex-end' },
  timeMine: { color: color.text.onAccent, opacity: 0.6 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space[8],
    marginHorizontal: space[16],
    marginTop: space[4],
    // Abstände abzüglich des Rands, damit das Feld so groß bleibt wie vorher
    paddingVertical: space[4] - stroke.focus,
    paddingLeft: space[16] - stroke.focus,
    paddingRight: space[4] - stroke.focus,
    borderRadius: radius.sm,
    backgroundColor: color.bg.surface,
    borderWidth: stroke.focus,
    borderColor: 'transparent',
  },
  input: { ...text.body, flex: 1, color: color.text.primary, maxHeight: 120, paddingVertical: space[8] },
  send: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: color.accent.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendOff: { opacity: emphasis.disabled },
  /**
   * Mono (Daria, 2026-11-28: „This looks inactive“): Feld weiß mit Rand statt grau, Senden ohne Text als Umriss statt
   * blass. Mit Text wird der Knopf voll schwarz.
   */
  composerMono: { backgroundColor: color.bg.screen, ...groundStyle, borderColor: color.text.primary, borderWidth: stroke.primary, paddingVertical: space[4] - stroke.primary, paddingLeft: space[16] - stroke.primary, paddingRight: space[4] - stroke.primary },
  sendOffMono: { backgroundColor: 'transparent', borderWidth: stroke.primary, borderColor: color.text.primary },
}));

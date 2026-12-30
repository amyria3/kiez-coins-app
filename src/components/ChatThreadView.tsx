import { useEffect, useRef, useState } from 'react';
import * as DocumentPicker from 'expo-document-picker';
import { Alert, FlatList, Image, Linking, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Image as PhotoImage } from 'expo-image';
import { Text } from '@kiezcoins/ui/components/T';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from './AuthorRow';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import {
  CHAT_FILE_MAX_BYTES,
  chatFileLink,
  fileSize,
  loadThread,
  markRead,
  refreshUnread,
  sendMessage,
  subscribeMessages,
  uploadChatFile,
  type ChatAttachment,
  type ChatMessage,
  type PickedFile,
} from '../data/chat';
import { choosePhoto } from './PhotoFields';

import { errorText } from '../data/remote';
import { useChallenge, useStore } from '../data/store';
import type { User } from '../data/types';
import { useFocusColor } from '@kiezcoins/ui/theme/signal';
import { themed, color, radius, size, space, text, groundStyle, withAlpha } from '@kiezcoins/ui/theme/tokens';
import { ROW_TWO } from '@kiezcoins/ui/components/desktopColumns';
import { pageHeadDeskTop } from '@kiezcoins/ui/components/SubScreen';
import { localeTag, t } from '@kiezcoins/sprache/texts';
import { useOfflinePendingIds } from '@kiezcoins/daten/lib/offline';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { ComposerFrame, ComposerPhoto, ComposerSend, composerInput, useGrowingInput } from './Composer';
import { KeyboardArea } from '@kiezcoins/ui/components/Keyboard';
import { appLook } from '@kiezcoins/ui/theme/look';
import { HandFrame } from '@kiezcoins/ui/components/HandFrame';
import { DOUBLE_ENTER, doubleEnterText } from '../lib/doubleEnter';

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
  // Gewählter Anhang, noch nicht gesendet (Maria, 21.12.2026: „Bilder / Anhänge per Chat verschicken“)
  const [file, setFile] = useState<PickedFile | null>(null);
  // Eine Datei aus dem Browser belegt als blob:-Adresse Speicher, bis sie freigegeben wird: beim Entfernen, Ersetzen
  // und nach dem Senden. Im Beispielmodus bleibt sie, dort zeigt die Nachricht sie weiter (demoUris).
  const replaceFile = (next: PickedFile | null) => {
    releaseBlob(file);
    setFile(next);
  };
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

  const send = async (text = draft) => {
    const body = text.trim();
    if ((!body && !file) || sending) return;
    const picked = file;
    setSending(true);
    setDraft('');
    setFile(null);
    try {
      const attachment = picked ? (live ? await uploadChatFile(currentUserId, picked) : demoAttachment(picked)) : undefined;
      const m = await sendMessage(currentUserId, params.id, body, live, undefined, attachment);
      if (live) releaseBlob(picked);
      setMessages((list) => (list && !list.some((x) => x.id === m.id) ? [...list, m] : list));
    } catch (error) {
      setDraft((d) => d || body);
      setFile((f) => f ?? picked);
      Alert.alert('Nicht gesendet', errorText(error));
    } finally {
      setSending(false);
    }
  };
  const canSend = (!!draft.trim() || !!file) && !sending;
  // Höchstens 6 Zeilen: Unter Menschen werden Nachrichten länger, und über der Tastatur bleibt der Verlauf zu sehen
  // (Vorschlag 2026-12-29, Maria entscheidet je Feld)
  const grow = useGrowingInput(draft, 6);
  // Zweimal Enter schickt ab, am Desktop (lib/doubleEnter.ts)
  const change = (next: string) => {
    const done = DOUBLE_ENTER ? doubleEnterText(draft, next) : null;
    if (done !== null) void send(done);
    else setDraft(next);
  };

  // Anhängen: Fotos (Kamera oder Mediathek, wie im Kommentar) oder jede Datei bis 20 MB, im Browser wie in der App.
  const pickPhoto = () =>
    choosePhoto((photo) => {
      const uri = typeof photo === 'object' && photo && 'uri' in photo ? photo.uri : undefined;
      if (uri) replaceFile({ uri, name: t('Foto') + '.jpg', type: 'image/jpeg' });
    }, { title: t('Bild anhängen') });
  const attach = () => {
    Alert.alert(t('Anhängen'), undefined, [
      { text: t('Bild auswählen'), onPress: pickPhoto },
      { text: t('Datei auswählen'), onPress: () => (Platform.OS === 'web' ? pickWebFile(replaceFile) : pickNativeFile(replaceFile)) },
      { text: t('Abbrechen'), style: 'cancel' },
    ]);
  };

  // Neueste unten: die Liste steht auf dem Kopf, daher umgekehrte Reihenfolge
  const items = messages ? [...messages].reverse() : [];
  // Ohne Netz gesendet: statt der Uhrzeit steht „Wartet auf Netz“, bis sie angekommen ist (wie der Hinweis im Feed)
  const waiting = useOfflinePendingIds(live ? currentUserId : undefined, 'messages');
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
                  {item.attachment ? <AttachmentView attachment={item.attachment} mine={mine} demoUri={demoUris.get(item.attachment.path)} /> : null}
                  {item.body ? (
                    <Text style={[styles.body, mine ? styles.bodyMine : null, item.challengeId ? styles.inset : null]} selectable>
                      {item.body}
                    </Text>
                  ) : null}
                  <Text style={[styles.time, mine ? styles.timeMine : null, item.challengeId ? styles.inset : null]}>
                    {waiting.has(item.id) ? t('Wartet auf Netz') : open ? fullDate(item.createdAt) : time(item.createdAt)}
                  </Text>
                </Pressable>
              </View>
            );
          }}
        />
        {file ? (
          // Gewählter Anhang über dem Feld, wie das Bild im Kommentar: Foto als Kachel, Datei mit Name und Größe
          file.type.startsWith('image/') ? (
            <ComposerPhoto source={{ uri: file.uri }} removeLabel={t('Anhang entfernen')} onRemove={() => replaceFile(null)} style={styles.draftImage} />
          ) : (
            <View style={styles.draftFile}>
              <Text noTranslate style={styles.draftFileName} numberOfLines={1}>
                {file.name}
              </Text>
              {file.size ? <Text style={styles.fileMeta}>{fileSize(file.size)}</Text> : null}
              <IconButton icon="close" iconSize={14} accessibilityLabel={t('Anhang entfernen')} onPress={() => replaceFile(null)} />
            </View>
          )
        ) : null}
        <ComposerFrame
          variant="chat"
          focused={focused}
          style={[styles.composerPlace, { marginBottom: Math.max(insets.bottom, space[12]) }]}
          // Büroklammer links neben dem Feld: hängt ein Bild an, im Browser auch eine Datei (Maria, 2026-12-23: Icon für Anhang)
          before={<IconButton icon="attach" accessibilityLabel={file ? t('Anhang ändern') : t('Bild oder Datei anhängen')} onPress={attach} iconSize={size.icon} />}
        >
          <TextInput
            style={[composerInput, grow.style]}
            onContentSizeChange={grow.onContentSizeChange}
            onLayout={grow.onLayout}
          {...grow.webRows}
            value={draft}
            onChangeText={change}
            placeholder={t('Nachricht an {name}', { name: friend.name })}
            placeholderTextColor={color.text.placeholder}
            selectionColor={focusColor}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            multiline
            maxLength={1000}
            accessibilityLabel={t('Nachricht schreiben')}
          />
          <ComposerSend canSend={canSend} onPress={() => void send()} accessibilityLabel={t('Senden')} />
          {grow.mirror}
        </ComposerFrame>
      </KeyboardArea>
    </View>
  );
}

/** Demo ohne Datenbank: Anhänge bleiben als lokale Adresse auf dem Gerät */
const demoUris = new Map<string, string>();
function demoAttachment(f: PickedFile): ChatAttachment {
  const path = `demo/${Date.now()}`;
  demoUris.set(path, f.uri);
  return { path, name: f.name, type: f.type, size: f.size ?? 0 };
}

/** Gibt die blob:-Adresse einer im Browser gewählten Datei frei */
function releaseBlob(f: PickedFile | null) {
  if (Platform.OS === 'web' && f?.uri.startsWith('blob:')) URL.revokeObjectURL(f.uri);
}

/** Browser: Dateiauswahl des Systems, jede Art bis 20 MB */
function pickWebFile(onPicked: (f: PickedFile) => void) {
  if (typeof document === 'undefined') return;
  const input = document.createElement('input');
  input.type = 'file';
  input.onchange = () => {
    const f = input.files?.[0];
    if (!f) return;
    if (f.size > CHAT_FILE_MAX_BYTES) {
      Alert.alert(t('Datei zu groß'), t('Im Chat kannst Du Dateien bis 20 MB senden.'));
      return;
    }
    onPicked({ uri: URL.createObjectURL(f), name: f.name, type: f.type, size: f.size });
  };
  input.click();
}

/** iPhone und Android: Dateiauswahl des Systems (expo-document-picker), jede Art bis 20 MB */
async function pickNativeFile(onPicked: (f: PickedFile) => void) {
  const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
  const f = result.canceled ? undefined : result.assets[0];
  if (!f) return;
  if (f.size != null && f.size > CHAT_FILE_MAX_BYTES) {
    Alert.alert(t('Datei zu groß'), t('Im Chat kannst Du Dateien bis 20 MB senden.'));
    return;
  }
  onPicked({ uri: f.uri, name: f.name, type: f.mimeType ?? 'application/octet-stream', size: f.size ?? undefined });
}

/** Breite eines Bildes in der Blase; die Höhe folgt dem Seitenverhältnis des Fotos */
const BUBBLE_IMAGE = 240;

/**
 * Anhang in der Blase. Bild: so breit wie `BUBBLE_IMAGE`, Antippen öffnet es groß. Datei: Name und Größe, Antippen
 * lädt sie herunter. Links holt die App erst beim Anzeigen, sie gelten eine Stunde.
 */
function AttachmentView({ attachment: a, mine, demoUri }: { attachment: ChatAttachment; mine: boolean; demoUri?: string }) {
  const image = a.type.startsWith('image/');
  const [uri, setUri] = useState<string | null>(demoUri ?? null);
  const [ratio, setRatio] = useState(4 / 3);
  useEffect(() => {
    if (!image || demoUri) return;
    let active = true;
    chatFileLink(a).then((u) => active && setUri(u));
    return () => void (active = false);
  }, [a, image, demoUri]);
  const open = async () => {
    const link = demoUri ?? (await chatFileLink(a, !image));
    if (link) Linking.openURL(link);
    else Alert.alert(t('Anhang nicht mehr da'), t('Anhänge verschwinden nach einem Monat.'));
  };
  if (image) {
    return (
      <Pressable accessibilityRole="imagebutton" accessibilityLabel={t('Bild groß ansehen')} onPress={open} style={({ pressed }) => [styles.photo, { aspectRatio: ratio }, pressed && styles.pressed]}>
        {uri ? (
          <PhotoImage
            source={{ uri }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            onLoad={(e) => e.source.width && e.source.height && setRatio(Math.min(2, Math.max(0.6, e.source.width / e.source.height)))}
          />
        ) : null}
      </Pressable>
    );
  }
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={t('Datei herunterladen: {name}', { name: a.name })} onPress={open} style={({ pressed }) => [styles.file, pressed && styles.pressed]}>
      <View style={styles.flexShrink}>
        <Text noTranslate style={[styles.body, mine ? styles.bodyMine : null, styles.fileName]} numberOfLines={2}>
          {a.name}
        </Text>
        <Text style={[styles.time, mine ? styles.timeMine : null, styles.fileSize]}>{fileSize(a.size)}</Text>
      </View>
      <Icon name="external" size={size.icon * 0.8} color={mine ? color.text.onAccent : color.text.primary} />
    </Pressable>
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
  /**
   * Am Desktop neben der Liste: Name und Foto auf der Höhe des Seitentitels links (Avatar 36 mittig auf dessen Zeile,
   * wie `chatDesktopTop` in Zeile 2 des Rasters), ohne eigene Linie darunter. Die halbe Linie über dem Verlauf endete vor dem Rand und
   * machte aus dem Kopf eine eigene Leiste über einer leeren Fläche (Maria, 21.12.2026: „nicht klar was wo anfängt“).
   */
  headerEmbedded: { paddingHorizontal: space[16], paddingTop: ROW_TWO + pageHeadDeskTop(text.pageTitleLong) + (text.pageTitleLong.lineHeight - 36) / 2, paddingBottom: space[16] },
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
  // Lage der Eingabezeile im Chat; Rahmen und Feld aus Composer.tsx
  composerPlace: { marginHorizontal: space[16], marginTop: space[4] },
  // Gewählter Anhang über dem Feld (ComposerPhoto wie im Kommentar), hier mit Luft zur Liste darüber
  draftImage: { marginTop: space[8] },
  draftFile: { flexDirection: 'row', alignItems: 'center', gap: space[8], marginHorizontal: space[16], marginTop: space[8], paddingLeft: space[12], borderRadius: radius.md, backgroundColor: color.bg.surface, alignSelf: 'flex-start', maxWidth: '80%' },
  draftFileName: { ...text.body, color: color.text.primary, flexShrink: 1 },
  fileMeta: { ...text.caption, color: color.text.secondary },
  photo: { width: BUBBLE_IMAGE, maxWidth: '100%', borderRadius: radius.md, overflow: 'hidden', backgroundColor: withAlpha(color.shade.black, 0.08) },
  file: { flexDirection: 'row', alignItems: 'center', gap: space[12], paddingVertical: space[4] },
  flexShrink: { flexShrink: 1 },
  fileName: { fontFamily: text.bodyStrong.fontFamily },
  fileSize: { alignSelf: 'flex-start' },
  // Mono: Senden ohne Text als Umriss statt blass, mit Text voll schwarz (Daria, 2026-11-28: „This looks inactive“)
}));

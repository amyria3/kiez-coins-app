import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { ScrollView } from '@kiezcoins/ui/components/Scroll';

import { useFeature } from '../data/unlock';
import { t } from '@kiezcoins/sprache/texts';
import { copyText } from '@kiezcoins/ui/lib/share';
import { FULL_LOOK, framePhotoFiles, shareImageFiles, type PhotoLook, type SheetAuthor } from '../lib/sheetImages';
import { loadCrosspostLook } from '../data/crosspostLook';
import { loadShareFriends, sendMessage } from '../data/chat';
import { errorText } from '../data/remote';
import { useStore } from '../data/store';
import type { User } from '../data/types';
import { useAccentColor, useFocusColor } from '@kiezcoins/ui/theme/signal';
import { appLook } from '@kiezcoins/ui/theme/look';
import { themed, color, radius, space, stroke, text, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { useGrowingInput } from './Composer';
import { Avatar } from './AuthorRow';
import { Button } from '@kiezcoins/ui/components/Button';
import { Dialog } from '@kiezcoins/ui/components/Dialog';
import { CheckOption } from '@kiezcoins/ui/components/Form';
import { SearchField } from '@kiezcoins/ui/components/SearchField';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Text } from '@kiezcoins/ui/components/T';

/**
 * Teilen mit Bild im Browser (Daria, 07.11.2026). Der Dialog erscheint sofort beim Antippen („Wir bereiten Deinen
 * Post vor“), solange Bilder und Link entstehen. Ist alles fertig, öffnet „Teilen“ das Teilen-Menü: Erst dieser
 * zweite Tipp darf es öffnen, nach dem Warten würde Safari es sonst verweigern.
 * Die Bilder gehen ohne Text raus, denn WhatsApp legt mitgeschickten Text als festen Kasten aufs Bild. Den Link
 * kopiert man stattdessen mit „Link kopieren“ und fügt ihn in die Nachricht ein.
 */
/**
 * `slides`: Blätter eines Text-Posts, sonst Fotos. `photos`: die Fotos ohne Rahmen, damit der Dialog sie im
 * eingestellten Look neu zeichnen kann.
 */
export type SharePrepared = {
  files: File[];
  message: string;
  slides?: boolean;
  photos?: { raw: File[]; author?: SheetAuthor };
  /**
   * Post, den man an Freund:innen in KiezCoins schicken darf (Daria, 2026-11-29). Nur bei Posts, die alle sehen
   * (`canSendToFriends` in shareChallenge.ts), private nur von der Ersteller:in. Dann zeigt der Dialog oben die Freunde-Reihe, auch auf dem Handy.
   */
  challengeId?: string;
};

/**
 * Look geteilter Fotos (Daria, 2026-11-15): immer so, wie unter Dein Konto › Funktionen › Weiterposten eingestellt
 * (Rahmen und Logo, `crosspostLook.ts`). Der Dialog hat dafür keine eigenen Schalter mehr. Abschalten wirkt nur,
 * wenn die Funktion `ohne_wasserzeichen` freigeschaltet ist (Daria, 2026-11-10).
 */
/** Gezeichnete Fotos des offenen Dialogs je Look */
const looks = new Map<string, File[]>();
const lookKey = (look: PhotoLook) => `${look.frame ? 1 : 0}${look.watermark ? 1 : 0}`;

type State =
  | { phase: 'preparing' }
  | { phase: 'ready'; prepared: SharePrepared; look: PhotoLook; busy?: boolean }
  | { phase: 'done'; prepared: SharePrepared; copied: boolean }
  | { phase: 'sent'; names: string[] }
  | { phase: 'failed'; reason: unknown };

let open: ((job: Promise<SharePrepared>, fallback: (message: string) => void) => void) | undefined;

/**
 * Dialog öffnen, während `job` Bilder und Text vorbereitet. Gibt es keine Bilder und keinen Post für Freund:innen,
 * läuft `fallback` (nur Text, z. B. das Teilen-Menü des Systems). Im Browser immer, auf dem Handy nur mit Post
 * für Freund:innen (Daria, 2026-11-29); sonst bleibt es dort beim Teilen-Menü des Systems.
 */
export function openShareDialog(job: Promise<SharePrepared>, fallback: (message: string) => void): boolean {
  if (!open) return false;
  open(job, fallback);
  return true;
}

/** Freund:innen, die die Reihe zeigt; der Rest steht unter „Alle“ */
const ROW_FRIENDS = 4;

/** Einmal im Root-Layout einbinden. */
export function ShareDialogHost() {
  const [state, setState] = useState<State | null>(null);
  const { mode, users, currentUserId } = useStore();
  const live = mode === 'live';
  const me = currentUserId || (live ? '' : 'ich');
  /** Freund:innen, zuletzt angeschriebene zuerst; null solange sie laden */
  const [friends, setFriends] = useState<User[] | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [sending, setSending] = useState(false);
  const fallbackRef = useRef<(message: string) => void>(() => undefined);
  const contextRef = useRef({ me, live, users });
  contextRef.current = { me, live, users };
  const canRemoveWatermark = useFeature('ohne_wasserzeichen');
  const canRemoveFrame = canRemoveWatermark;

  /** Erlaubter Look: Was nicht freigeschaltet ist, bleibt an */
  const allowed = (look: PhotoLook): PhotoLook => ({
    frame: look.frame || !canRemoveFrame,
    watermark: look.watermark || !canRemoveWatermark,
  });

  /** Fotos im gewünschten Look zeichnen; der Teilen-Knopf wartet so lange */
  const applyLook = (prepared: SharePrepared, wanted: PhotoLook) => {
    const look = allowed(wanted);
    const photos = prepared.photos;
    const key = lookKey(look);
    const known = looks.get(key);
    if (!photos || known) {
      setState({ phase: 'ready', prepared: known ? { ...prepared, files: known } : prepared, look });
      return;
    }
    setState({ phase: 'ready', prepared, look, busy: true });
    framePhotoFiles(photos.raw, photos.author, look)
      .then((files) => {
        looks.set(key, files);
        setState((s) => (s?.phase === 'ready' && lookKey(s.look) === key ? { ...s, prepared: { ...s.prepared, files }, busy: false } : s));
      })
      .catch(() => setState((s) => (s?.phase === 'ready' ? { ...s, busy: false } : s)));
  };
  // Der Dialog wird einmal angemeldet; so sieht er trotzdem die aktuelle Freischaltung
  const applyLookRef = useRef(applyLook);
  applyLookRef.current = applyLook;

  useEffect(() => {
    let current = 0;
    open = (job, fallback) => {
      const id = ++current;
      fallbackRef.current = fallback;
      setState({ phase: 'preparing' });
      setSelected([]);
      setNote('');
      setShowAll(false);
      setFriends(null);
      const ctx = contextRef.current;
      // Freund:innen laden, während Bilder und Link entstehen. Demo: Beispielpersonen wie in den Chats.
      if (ctx.me) {
        const demoFriends = ctx.users.filter((u) => u.id !== ctx.me && !u.group).slice(0, 6);
        loadShareFriends(ctx.me, ctx.live, demoFriends).then((list) => id === current && setFriends(list));
      } else setFriends([]);
      job
        .then((prepared) => {
          if (id !== current) return;
          if (!prepared.files.length && !prepared.challengeId) {
            setState(null);
            fallback(prepared.message);
          } else if (!prepared.files.length) {
            setState({ phase: 'ready', prepared, look: FULL_LOOK });
          } else {
            looks.clear();
            if (prepared.photos) looks.set(lookKey(FULL_LOOK), prepared.files);
            loadCrosspostLook()
              .catch(() => FULL_LOOK)
              .then((look) => id === current && applyLookRef.current(prepared, look));
          }
        })
        .catch((reason) => id === current && setState({ phase: 'failed', reason }));
    };
    return () => {
      open = undefined;
    };
  }, []);

  // Ohne Bilder und ohne Freund:innen bringt der Dialog nichts: gleich weiter zum Teilen wie bisher
  const nothingToShow = state?.phase === 'ready' && !state.prepared.files.length && friends?.length === 0;
  useEffect(() => {
    if (!nothingToShow || state?.phase !== 'ready') return;
    const { message } = state.prepared;
    setState(null);
    fallbackRef.current(message);
  }, [nothingToShow, state]);

  if (!state) return null;
  if (nothingToShow) return null;
  const close = () => setState(null);

  const friendList = friends ?? [];
  const nameOf = (id: string) => friendList.find((f) => f.id === id)?.firstName || friendList.find((f) => f.id === id)?.name || '';
  const toggle = (id: string) => setSelected((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  /** An alle Gewählten schicken; wer nicht klappt, bleibt gewählt */
  const send = async (prepared: SharePrepared) => {
    if (!prepared.challengeId || !selected.length || sending) return;
    setSending(true);
    const results = await Promise.allSettled(selected.map((id) => sendMessage(me, id, note, live, prepared.challengeId)));
    setSending(false);
    const failed = selected.filter((_, i) => results[i].status === 'rejected');
    const sent = selected.filter((id) => !failed.includes(id));
    if (!failed.length) {
      setState({ phase: 'sent', names: sent.map(nameOf) });
      return;
    }
    setSelected(failed);
    const reason = results.find((r): r is PromiseRejectedResult => r.status === 'rejected')?.reason;
    Alert.alert(t('Nicht gesendet'), errorText(reason));
  };

  const copy = async (prepared: SharePrepared) => {
    if (await copyText(prepared.message)) setState({ phase: 'done', prepared, copied: true });
    else Alert.alert(t('Link nicht kopiert'), t('Dein Browser lässt das Kopieren nicht zu.'));
  };

  let title: string;
  let message: string | undefined;
  let body: React.ReactNode = null;
  if (state.phase === 'preparing') {
    title = t('Wir bereiten Deinen Post vor');
    body = <ActivityIndicator color={color.text.primary} style={styles.spinner} />;
  } else if (state.phase === 'failed') {
    title = t('Teilen hat nicht geklappt');
    // Grund statt „Versuche es noch mal“ (Daria, 2026-12-02): errorText sagt, ob es am Netz oder an uns liegt
    message = errorText(state.reason);
    body = <Button label={t('OK')} onPress={close} />;
  } else if (state.phase === 'ready' && showAll) {
    // „Alle“: ganze Freundesliste mit Suche (Daria, 2026-11-29)
    title = t('An Freund:innen senden');
    body = <AllFriends friends={friendList} selected={selected} onToggle={toggle} onDone={() => setShowAll(false)} />;
  } else if (state.phase === 'ready') {
    const { prepared } = state;
    title = t('Dein Post ist bereit');
    const n = prepared.files.length;
    const withFriends = !!prepared.challengeId && friendList.length > 0;
    // Mit Freunde-Reihe ohne Erklärsatz wie im Entwurf (Daria, 2026-11-29); die Knöpfe sprechen für sich
    message = !n || withFriends
      ? undefined
      : prepared.slides
        ? n > 1
          ? t('Teile die {count} Slides. Den Link kopierst Du danach für Deine Nachricht.', { count: n })
          : t('Teile die Slide. Den Link kopierst Du danach für Deine Nachricht.')
        : n > 1
          ? t('Teile die {count} Bilder. Den Link kopierst Du danach für Deine Nachricht.', { count: n })
          : t('Teile das Bild. Den Link kopierst Du danach für Deine Nachricht.');
    const { busy } = state;
    const picked = withFriends && selected.length > 0;
    // Reihe: die zuletzt Angeschriebenen; unter „Alle“ Gewählte rücken nach vorn, ohne dass die Reihe beim Antippen springt
    const base = friendList.slice(0, ROW_FRIENDS);
    const extra = friendList.filter((f) => selected.includes(f.id) && !base.includes(f));
    const row = [...extra, ...base].slice(0, ROW_FRIENDS);
    const names = selected.map(nameOf);
    const sendLabel =
      names.length === 1
        ? t('An {name} senden', { name: names[0] })
        : names.length === 2
          ? t('An {a} und {b} senden', { a: names[0], b: names[1] })
          : t('An {count} Freund:innen senden', { count: names.length });
    // Nach außen: Bilder im Browser, sonst Link über das Teilen-Menü des Systems
    const shareLabel = !n ? t('Teilen') : prepared.slides ? t('Als Slide teilen') : n > 1 ? t('Bilder teilen') : t('Bild teilen');
    const shareOut = () => {
      if (!n) {
        fallbackRef.current(prepared.message);
        return;
      }
      // Ohne await davor: Safari öffnet das Teilen-Menü nur direkt nach dem Tipp
      shareImageFiles(prepared.files).then((result) => {
        if (result === 'cancelled') return;
        setState({ phase: 'done', prepared, copied: false });
      });
    };
    body = (
      <>
        {withFriends ? (
          <>
            <Text style={[text.labelSm, styles.label]}>{t('An Freund:innen in KiezCoins')}</Text>
            <View style={styles.friendRow}>
              {row.map((f) => (
                <FriendChoice key={f.id} user={f} chosen={selected.includes(f.id)} onPress={() => toggle(f.id)} />
              ))}
              {friendList.length > ROW_FRIENDS ? <MoreChoice onPress={() => setShowAll(true)} /> : null}
            </View>
            {picked ? (
              <>
                <NoteField value={note} onChange={setNote} />
                <Button label={sendLabel} busy={sending} onPress={() => send(prepared)} />
              </>
            ) : null}
            <View style={styles.divider}>
              <View style={styles.dividerLine} />
              <Text style={[text.small, styles.dividerText]}>{t('oder nach außen')}</Text>
              <View style={styles.dividerLine} />
            </View>
          </>
        ) : null}
        {/* Sind Freund:innen gewählt, ist Senden der Hauptknopf; Teilen tritt eine Stufe zurück (Daria, 2026-11-29) */}
        <Button label={shareLabel} variant={picked ? 'secondary' : 'primary'} busy={busy} onPress={shareOut} />
        <Button label={t('Link kopieren')} variant={picked ? 'ghost' : 'secondary'} onPress={() => copy(prepared)} />
        {picked ? null : <Button label={t('Abbrechen')} variant="ghost" onPress={close} />}
      </>
    );
  } else if (state.phase === 'sent') {
    const { names } = state;
    title = t('Gesendet');
    message =
      names.length === 1
        ? t('{name} findet Deinen Post im Chat.', { name: names[0] })
        : t('{count} Freund:innen finden Deinen Post im Chat.', { count: names.length });
    body = <Button label={t('Fertig')} onPress={close} />;
  } else {
    const { prepared, copied } = state;
    title = copied ? t('Link kopiert') : t('Link zum Post');
    message = copied
      ? t('Füge ihn in Deine Nachricht ein.')
      : t('Kopiere den Link und füge ihn in Deine Nachricht ein.');
    body = (
      <>
        {copied ? null : <Button label={t('Link kopieren')} onPress={() => copy(prepared)} />}
        <Button label={copied ? t('Fertig') : t('Nicht nötig')} variant={copied ? 'primary' : 'ghost'} onPress={close} />
      </>
    );
  }

  return (
    // Notizfeld: Auf dem Handy rückt der Dialog über die Tastatur
    <Dialog title={title} message={message} onDismiss={close} avoidKeyboard buttons={body} />
  );
}

const AVATAR = 52;

/** Ring und Haken in der Farbe des Bereichs, z. B. Senf in „Me & Myself“ */
function FriendChoice({ user, chosen, onPress }: { user: User; chosen: boolean; onPress: () => void }) {
  const accent = useAccentColor();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: chosen }}
      accessibilityLabel={user.name}
      onPress={onPress}
      style={({ pressed }) => [styles.choice, pressed && styles.pressed]}
    >
      <View style={[styles.ring, chosen && { borderColor: accent }]}>
        <Avatar user={user} diameter={AVATAR} badge={false} />
        {chosen ? (
          <View style={[styles.tick, { backgroundColor: accent }]}>
            <Icon name="check" size={12} color={color.text.onAccent} />
          </View>
        ) : null}
      </View>
      <Text noTranslate style={[text.small, styles.choiceName]} numberOfLines={1}>
        {user.firstName || user.name}
      </Text>
    </Pressable>
  );
}

function MoreChoice({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.choice, pressed && styles.pressed]}>
      <View style={styles.ring}>
        <View style={styles.more}>
          <Icon name="more" size={20} color={color.text.primary} />
        </View>
      </View>
      <Text style={[text.small, styles.choiceName]}>{t('Alle')}</Text>
    </Pressable>
  );
}

/**
 * Notiz zum Post. Durchscheinend mit feiner Linie statt grauer Fläche, passend zum umrandeten Knopf darunter
 * (Daria, 2026-11-29: Grau „passt farblich nicht“). Mono: weiß mit Rand in Tinte wie das Chat-Feld.
 */
function NoteField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [focused, setFocused] = useState(false);
  const focusColor = useFocusColor();
  // Höchstens 3 Zeilen: Der Dialog steht mit Vorschau und Knöpfen über der Tastatur, die Notiz ist ein kurzer Satz
  // (Vorschlag 2026-12-29, Maria entscheidet je Feld)
  // Rand und Innenabstand am Kasten außen, das Feld darin ohne Innenabstand: So zeigt es beim Rollen ganze Zeilen
  // mit dem Abstand darum (wie `composerStyles.input`, 2026-12-30)
  const grow = useGrowingInput(value, 3);
  const input = useRef<TextInput>(null);
  return (
    <Pressable
      accessible={false}
      onPress={() => input.current?.focus()}
      style={[styles.note, appLook.isMono && styles.noteMono, focused && { borderColor: focusColor }]}
    >
      <TextInput
        ref={input}
        value={value}
        onChangeText={onChange}
        placeholder={t('Ein paar Worte dazu (freiwillig)')}
        placeholderTextColor={color.text.placeholder}
        selectionColor={focusColor}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        maxLength={1000}
        multiline
        {...grow.webRows}
        onContentSizeChange={grow.onContentSizeChange}
        onLayout={grow.onLayout}
        accessibilityLabel={t('Notiz zum Post')}
        style={[text.body, styles.noteInput, grow.style]}
      />
      {grow.mirror}
    </Pressable>
  );
}

/** Ganze Freundesliste mit Suche */
function AllFriends({ friends, selected, onToggle, onDone }: { friends: User[]; selected: string[]; onToggle: (id: string) => void; onDone: () => void }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = q ? friends.filter((f) => f.name.toLowerCase().includes(q)) : friends;
  return (
    <>
      <SearchField variant="outlined" value={query} onChangeText={setQuery} placeholder={t('Suchen')} accessibilityLabel={t('Freund:innen suchen')} />
      <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
        {shown.map((f) => (
          <CheckOption
            key={f.id}
            variant="person"
            label={f.name}
            selected={selected.includes(f.id)}
            onPress={() => onToggle(f.id)}
            leading={<Avatar user={f} diameter={36} badge={false} />}
          />
        ))}
        {shown.length ? null : <Text style={[text.body, styles.message]}>{t('Niemand gefunden.')}</Text>}
      </ScrollView>
      <Button label={t('Fertig')} onPress={onDone} />
    </>
  );
}

const styles = themed(() => StyleSheet.create({
  message: { color: color.text.secondary },
  // Ladekreis an der linken Linie des Texts darüber statt über die ganze Breite gedehnt
  spinner: { alignSelf: 'flex-start' },
  pressed: { opacity: 0.7 },
  label: { color: color.text.secondary, marginBottom: space[4] },
  friendRow: { flexDirection: 'row', gap: space[12], marginBottom: space[8] },
  choice: { alignItems: 'center', gap: space[6], width: AVATAR + 6 },
  // Ring mit Abstand zum Bild; ohne Wahl unsichtbar, damit nichts springt
  ring: { borderRadius: radius.full, borderWidth: 2.5, borderColor: 'transparent', padding: 1.5 },
  tick: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 20,
    height: 20,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceName: { color: color.text.primary, maxWidth: AVATAR + 6 },
  more: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: radius.full,
    borderWidth: stroke.primary,
    borderColor: color.line.section,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: {
    color: color.text.primary,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: color.line.row,
    paddingHorizontal: space[12],
    paddingVertical: space[8],
    minHeight: 44,
    justifyContent: 'center',
  },
  noteInput: { color: color.text.primary, paddingTop: 0, paddingBottom: 0, paddingHorizontal: 0 },
  noteMono: { backgroundColor: color.bg.screen, ...groundStyle, borderColor: color.text.primary, borderWidth: stroke.primary },
  divider: { flexDirection: 'row', alignItems: 'center', gap: space[8], marginTop: space[8] },
  dividerLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: color.line.section },
  dividerText: { color: color.text.secondary },
  list: { maxHeight: 280 },
}));

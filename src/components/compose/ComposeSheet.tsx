import { peekRoutinePost } from '@kiezcoins/daten/data/reminders';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ScrollView } from '@kiezcoins/ui/components/Scroll';
import { useRouter } from 'expo-router';

import { themed, color, radius, space, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { ActionBar } from '@kiezcoins/ui/components/ActionBar';
import { GroupBar, GroupsEmpty } from '../GroupBar';
import type { Group } from '../../data/types';
import { NudgeScrollProvider, useNudgeScroll } from '@kiezcoins/ui/components/Nudge';
import { useGroupTaskForm } from './GroupTaskForm';
import { useGroupPhotoForm } from './GroupPhotoForm';
import { usePublicComposeForm } from './PublicComposeForm';
import { useBeforeAfterStartForm } from './BeforeAfterForm';
import { TypeSwitch } from './TypeSwitch';
import { useFeature } from '../../data/unlock';
import { DraftStrip } from './DraftStrip';
import { useComposeSheetContent, type ComposeContent } from './compose';
import { KeyboardArea } from '@kiezcoins/ui/components/Keyboard';
import { PrivateSignalProvider } from '@kiezcoins/ui/theme/signal';

/** Beitragstypen im Kiez, in dieser Reihenfolge (Daria, 2026-10-31). Alle immer an (Daria, 27.10.2026). */
const PUBLIC_TYPES = [
  // Text vor Bild, in allen Reitern (Daria, 07.11.2026). Rätsel gleich rechts neben Text (Daria, 12.12.2026)
  { key: 'text', label: 'Text' },
  { key: 'riddle', label: 'Rätsel' },
  { key: 'photo', label: 'Bild' },
  { key: 'before_after', label: 'Me-Challenge' },
  { key: 'individual', label: 'We-Challenge' },
] as const;
/** Privat: ohne We-Challenge, die braucht andere, die sie annehmen (Daria, 27.10.2026), und ohne Rätsel, aus demselben Grund */
const PRIVATE_TYPES = [
  { key: 'text', label: 'Text' },
  { key: 'photo', label: 'Bild' },
  { key: 'before_after', label: 'Me-Challenge' },
] as const;
/** In Gruppen: Aufgabe mit Edensteinen, Vorher-Nachher oder Bild (Daria, 27.10.2026) */
export const GROUP_TYPES = [
  { key: 'text', label: 'Text' },
  { key: 'riddle', label: 'Rätsel' },
  { key: 'photo', label: 'Bild' },
  { key: 'before_after', label: 'Me-Challenge' },
  { key: 'task', label: 'We-Challenge' },
] as const;

/** Gewählte Art, gleich für Privat, Kiez und Gruppen: Die We-Challenge heißt im Kiez `individual`, in Gruppen `task`. */
export type ComposeKind = 'photo' | 'text' | 'riddle' | 'before_after' | 'we';
type Kind = ComposeKind;

/** Überschrift des Blatts je Art (Daria, 2026-11-14: Titel passt nicht zur Auswahl) */
export const COMPOSE_TITLE: Record<ComposeKind, string> = {
  text: 'Text posten',
  riddle: 'Rätsel posten',
  photo: 'Bild posten',
  before_after: 'Me-Challenge erstellen',
  we: 'We-Challenge erstellen',
};
type KindProps = { kind: Kind; setKind: (kind: Kind) => void };

type Props = {
  /** 'private' (Reiter „Privat“), 'public' (Reiter „Kiez“ oder „Überall“) oder die gewählte Gruppe */
  target: 'private' | 'public' | string | undefined;
  /** Reiter „Kiez“ statt „Überall“: Der Post erscheint nur im Kiez (Daria, 01.12.2026) */
  nearby?: boolean;
  onDone: () => void;
  /** Der Ort (Pille darüber) ist bestätigt: Jetzt wird der Typ lila, bis die Person ihn berührt (Daria, 2026-10-31) */
  placeConfirmed?: boolean;
  /** Gruppen zur Auswahl im Blatt (Daria, 2026-11-14): Unter „Gruppen“ steht, in welche Gruppe der Post geht */
  groups?: Group[];
  onSelectGroup?: (id: string) => void;
  /** Gewählte Art, für die Überschrift im Feed */
  onKindChange?: (kind: ComposeKind) => void;
};

/**
 * Inhalt des Erstellen-Blatts über dem Feed. Beide Formulare bleiben geladen, damit ein Wechsel der Pille
 * nichts verliert. Die Bewegung (von unten, federnd) macht feed.tsx.
 */
export function ComposeSheet({ target, nearby = false, onDone, placeConfirmed = true, groups = [], onSelectGroup, onKindChange }: Props) {
  // Foto, Titel und Text gelten für alle Formulare im Blatt (Daria, 25.10.2026),
  // seit 07.11.2026 auch Blätter, Zusatzfotos, Text auf dem Foto und die gewählte Art
  // Aus einer Erinnerung: Titel und Beschreibung als Me-Challenge vorbelegt (Daria, 2026-11-10)
  const [routine] = useState(peekRoutinePost);
  const shared = useComposeSheetContent(routine ? { title: routine.title, text: routine.text } : {});
  // Vorausgewählt ist überall der Post (Bild), privat wie im Kiez (Daria, 2026-11-05)
  const [kind, setKind] = useState<Kind>(routine ? 'before_after' : 'photo');
  // Privat gibt es keine We-Challenge und kein Rätsel, dort zeigt das Blatt das Bild (siehe PublicBody)
  const shownKind: Kind = (kind === 'we' || kind === 'riddle') && target === 'private' ? 'photo' : kind;
  useEffect(() => onKindChange?.(shownKind), [shownKind, onKindChange]);
  return (
    <View style={styles.sheet}>
      <View style={[styles.flex, target === 'private' ? null : styles.hidden]}>
        {/* Unter „Privat“ ist Gelb die Signalfarbe statt Lila (Daria, 2026-11-12) */}
        <PrivateSignalProvider value>
          <PublicBody onDone={onDone} shared={shared} isPrivate turn={placeConfirmed} kind={kind} setKind={setKind} />
        </PrivateSignalProvider>
      </View>
      <View style={[styles.flex, target === 'public' ? null : styles.hidden]}>
        <PublicBody onDone={onDone} shared={shared} nearby={nearby} turn={placeConfirmed} kind={kind} setKind={setKind} />
      </View>
      <View style={[styles.flex, target === 'public' || target === 'private' ? styles.hidden : null]}>
        {target && target !== 'public' && target !== 'private' ? (
          <GroupBody key={target} groupId={target} onDone={onDone} shared={shared} turn={placeConfirmed} kind={kind} setKind={setKind} groups={groups} onSelectGroup={onSelectGroup} />
        ) : (
          <NoGroup />
        )}
      </View>
    </View>
  );
}

function SheetScroll({ children, actions }: { children: React.ReactNode; actions: React.ReactNode }) {
  const scrollRef = useRef<ScrollView>(null);
  const nudge = useNudgeScroll(scrollRef);
  return (
    <KeyboardArea style={styles.flex}>
      <NudgeScrollProvider value={nudge}>
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          scrollEventThrottle={32}
          onScroll={(e) => nudge.onScroll(e.nativeEvent.contentOffset.y)}
        >
          {children}
        </ScrollView>
        <ActionBar>{actions}</ActionBar>
      </NudgeScrollProvider>
    </KeyboardArea>
  );
}

/** Nach „Vorher posten“: Blatt zu, weiter zum Timer */
function useOpenTimer(onDone: () => void) {
  const router = useRouter();
  return (id: string) => {
    onDone();
    router.push({ pathname: '/before-after/[id]', params: { id } });
  };
}

function PublicBody({ onDone, shared, isPrivate = false, nearby = false, turn, kind, setKind }: { onDone: () => void; shared: ComposeContent; isPrivate?: boolean; nearby?: boolean; turn: boolean } & KindProps) {
  const riddleOn = useFeature('raetsel');
  const options: readonly { key: (typeof PUBLIC_TYPES)[number]['key']; label: string }[] = isPrivate
    ? PRIVATE_TYPES
    : PUBLIC_TYPES.filter((o) => riddleOn || o.key !== 'riddle');
  // Privat gibt es keine We-Challenge und kein Rätsel: dort zeigt das Blatt das Bild, im Kiez bleibt die Wahl
  const type: (typeof PUBLIC_TYPES)[number]['key'] =
    kind === 'we' ? (isPrivate ? 'photo' : 'individual') : kind === 'riddle' && (isPrivate || !riddleOn) ? 'photo' : kind;
  const setType = (key: (typeof PUBLIC_TYPES)[number]['key']) => setKind(key === 'individual' ? 'we' : key);
  const post = usePublicComposeForm(onDone, type === 'photo' ? 'photo' : 'individual', shared, isPrivate, false, nearby);
  const textPost = usePublicComposeForm(onDone, 'photo', shared, isPrivate, true, nearby);
  const riddle = usePublicComposeForm(onDone, 'photo', shared, false, false, nearby, true);
  const ba = useBeforeAfterStartForm(undefined, useOpenTimer(onDone), shared, isPrivate, nearby);
  const isBa = type === 'before_after';
  const form = type === 'text' ? textPost : type === 'riddle' ? riddle : post;
  return (
    <SheetScroll actions={isBa ? ba.button : form.buttons}>
      <DraftStrip target={isPrivate ? 'private' : 'public'} onClose={onDone} />
      {options.length > 1 ? <TypeSwitch options={options} value={type} onChange={setType} turn={turn} /> : null}
      {isBa ? ba.fields : form.fields}
    </SheetScroll>
  );
}

function GroupBody({
  groupId,
  onDone,
  shared,
  turn,
  kind,
  setKind,
  groups,
  onSelectGroup,
}: { groupId: string; onDone: () => void; shared: ComposeContent; turn: boolean; groups: Group[]; onSelectGroup?: (id: string) => void } & KindProps) {
  const router = useRouter();
  const riddleOn = useFeature('raetsel', groupId);
  const options = GROUP_TYPES.filter((o) => riddleOn || o.key !== 'riddle');
  const type: (typeof GROUP_TYPES)[number]['key'] = kind === 'we' ? 'task' : kind === 'riddle' && !riddleOn ? 'photo' : kind;
  const setType = (key: (typeof GROUP_TYPES)[number]['key']) => setKind(key === 'task' ? 'we' : key);
  const openPost = (id: string) => {
    onDone();
    router.push(`/challenge/${id}`);
  };
  // Entwurf gespeichert: Blatt zu, wie im Kiez
  const task = useGroupTaskForm(groupId, {}, openPost, shared, onDone);
  const photo = useGroupPhotoForm(groupId, openPost, shared, onDone);
  const textPost = useGroupPhotoForm(groupId, openPost, shared, onDone, undefined, true);
  const riddle = useGroupPhotoForm(groupId, openPost, shared, onDone, undefined, false, undefined, true);
  const ba = useBeforeAfterStartForm(groupId, useOpenTimer(onDone), shared);
  const form = type === 'before_after' ? ba : type === 'photo' ? photo : type === 'text' ? textPost : type === 'riddle' ? riddle : task;
  return (
    <SheetScroll actions={form.button}>
      <DraftStrip target={groupId} onClose={onDone} />
      {/* Welche Gruppe (Daria, 2026-11-14); Titel, Text und Foto bleiben beim Wechsel erhalten */}
      {onSelectGroup ? (
        <GroupBar
          compact
          groups={groups}
          selectedId={groupId}
          onSelect={onSelectGroup}
          onCreate={() => router.push('/groups/new')}
        />
      ) : null}
      {options.length > 1 ? <TypeSwitch options={options} value={type} onChange={setType} turn={turn} /> : null}
      {form.fields}
    </SheetScroll>
  );
}

function NoGroup() {
  const router = useRouter();
  return (
    <View style={styles.content}>
      <GroupsEmpty onCreate={() => router.push('/groups/new')} onJoin={() => router.push('/groups/join')} />
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  sheet: {
    flex: 1,
    backgroundColor: color.bg.screen, ...groundStyle,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    overflow: 'hidden',
  },
  flex: { flex: 1 },
  hidden: { display: 'none' },
  // Oben wenig Luft, damit Ort und Typ als Paar lesen (Daria, 2026-10-31)
  content: { padding: space[16], paddingTop: space[4], gap: space[16], paddingBottom: space[24] },
}));

import { useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { groupEntryMenu } from '@kiezcoins/ui/lib/actions';
import { answerOf, doneBy, doneOn, entryKind, isUndatedEntry, peopleInOrder, type BusySlot, type GroupEntry, type GroupPerson } from '@kiezcoins/daten/data/groupEntryDates';
import { whenText } from '../../data/katerRoutine';
import { capitalize } from '@kiezcoins/daten/data/reminderDates';
import { errorText } from '../../data/remote';
import { useStore } from '../../data/store';
import { t } from '@kiezcoins/sprache/texts';
import type { User } from '../../data/types';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { ManageButton, resolveActions } from '@kiezcoins/ui/components/ActionMenu';
import { Avatar } from '../AuthorRow';
import { ClampText } from '@kiezcoins/ui/components/ClampText';
import { LinkedText } from '@kiezcoins/ui/components/Content';
import { ReminderExtrasRow } from '@kiezcoins/routine/ReminderExtras';
import { Text } from '@kiezcoins/ui/components/T';
import { Card, CardHead, DoneState, HandButton, useExpanded } from './cards';
import { styles as cardStyles } from './styles';
import { setExpandedCard } from '../../data/routineView';

/**
 * Karten der gemeinsamen Kalender (Maria Arkadieff, 2026-12-28, Mockup „Gemeinsam nutzen“). Sie sehen aus wie die
 * eigenen Karten derselben Art (Termin olive, Aufgabe senf), denn die Entwürfe arbeiten ohne Farbe je Kalender. Woher
 * ein Eintrag kommt, sagt der Name der Gruppe vor der Zeit („Familie · Heute um 19:30“), wie der Name eines Stapels.
 *
 * Texte so, wie man sie sagt (Maria, 2026-12-28: „„Bin dabei“ vlt statt [Zusagen]“): „Bin dabei“ / „Kann nicht“,
 * „Wer ist dabei“, „Eingetragen von“, „noch offen“.
 */

/** Schlüssel der Karte im Stapel, auch für Links aus Mitteilungen (`/routine?karte=g:<id>`) */
export const groupCardKey = (id: string) => `g:${id}`;

export type GroupEntryActions = {
  onAnswer: (e: GroupEntry, answer: 'yes' | 'no') => Promise<void>;
  onDone: (e: GroupEntry, day: string, done: boolean) => Promise<void>;
  onEdit: (e: GroupEntry) => void;
  onDelete: (e: GroupEntry) => void;
};

export function GroupEntryCard({
  entry: e,
  day,
  me,
  canEdit,
  actions,
}: {
  entry: GroupEntry;
  /** Tag, an dem die Karte liegt („JJJJ-MM-TT“); feste Tage gelten je Tag */
  day: string;
  me?: string;
  canEdit: boolean;
  actions: GroupEntryActions;
}) {
  const router = useRouter();
  const key = groupCardKey(e.id);
  const open = useExpanded(key);
  const menu = useRef<(() => void) | null>(null);
  const [busy, setBusy] = useState(false);
  const kind = entryKind(e);
  const mine = answerOf(e, me);
  const done = doneOn(e, day);
  // Mittragen (Bin dabei / Kann nicht) bei Terminen und bei allem, wo jemand eingetragen ist. Eine Aufgabe für alle
  // („Müll rausbringen“) erledigt eine Person für alle.
  const answers = kind === 'termin' || e.people.length > 0;
  const run = (job: () => Promise<void>) => {
    setBusy(true);
    job()
      .catch((error) => Alert.alert(t('Nicht gespeichert'), errorText(error)))
      .finally(() => setBusy(false));
  };
  const answer = (a: 'yes' | 'no') => run(() => actions.onAnswer(e, a));
  const setDone = (d: boolean) => run(() => actions.onDone(e, day, d));
  const items = resolveActions(
    groupEntryMenu({ canEdit, done }),
    {
      edit: () => actions.onEdit(e),
      toGroup: () => router.push({ pathname: '/groups/[id]', params: { id: e.groupId } }),
      undo: () => setDone(false),
      delete: () => actions.onDelete(e),
    },
    { group: e.groupName },
  );
  const more = <ManageButton dots={color.routine.ink} style={cardStyles.more} label="Mehr zu diesem Eintrag" openRef={menu} items={items} />;
  const bg = kind === 'termin' ? color.routine.fixed : color.routine.task;

  return (
    <Card
      bg={bg}
      tiltKey={key}
      open={open}
      onPress={() => setExpandedCard(open ? null : key)}
      // Ziehen wie bei eigenen Karten: rechts erledigt bzw. dabei, links kann nicht. Löschen nur über das Menü, denn der
      // Eintrag gehört allen in der Gruppe.
      onDragRight={answers ? (mine === 'yes' ? undefined : () => answer('yes')) : done ? undefined : () => setDone(true)}
      onDragLeft={answers && mine !== 'no' ? () => answer('no') : undefined}
      leftLabel="Kann nicht"
      head={<CardHead lead={<GroupFaces groupId={e.groupId} ring={bg} />} stack={e.groupName} meta={isUndatedEntry(e) ? t('Irgendwann') : whenText({ onDate: day, atTime: e.atTime, untilTime: e.untilTime })} title={capitalize(e.want)} struck={!answers && done} />}
    >
      <ReminderExtrasRow place={e.place} phone={e.phone} link={e.link} ink={color.routine.ink} />
      {!open && e.people.length ? <PeopleLine people={e.people} me={me} /> : null}
      {open ? <GroupEntryDetail entry={e} me={me} /> : null}
      <View style={cardStyles.actions}>
        {answers ? (
          mine === 'yes' ? (
            <DoneState label={t('Du bist dabei')} hint="Tippen ändert die Antwort" onUndo={busy ? undefined : () => answer('no')} />
          ) : mine === 'no' ? (
            <DoneState label={t('Du kannst nicht')} hint="Tippen ändert die Antwort" onUndo={busy ? undefined : () => answer('yes')} />
          ) : (
            <>
              <HandButton label="Kann nicht" onPress={() => answer('no')} disabled={busy} />
              <HandButton label="Bin dabei" onPress={() => answer('yes')} filled bg={bg} disabled={busy} />
            </>
          )
        ) : done ? (
          <DoneState
            label={doneBy(e, day) ? t('Erledigt von {name}', { name: doneBy(e, day) ?? '' }) : t('Erledigt')}
            onUndo={busy ? undefined : () => setDone(false)}
          />
        ) : (
          <HandButton label="Erledigt" onPress={() => setDone(true)} filled bg={bg} disabled={busy} />
        )}
        {more}
      </View>
    </Card>
  );
}

/**
 * Zugeklappt: die Namen der Personen, die dabei sind. Ohne Profilkreise, die stehen schon im Kopf (Maria, 2026-12-28,
 * Pin auf „Tom, Du“: „Die Kreise hier nicht nochmal zeigen“).
 */
function PeopleLine({ people, me }: { people: GroupPerson[]; me?: string }) {
  const shown = peopleInOrder(people.filter((p) => p.answer !== 'no'), me);
  if (!shown.length) return null;
  return (
    <View style={styles.people}>
      <ClampText noTranslate style={cardStyles.sub} lines={1}>
        {shown.map((p) => (p.userId === me ? t('Du') : p.name)).join(', ')}
      </ClampText>
    </View>
  );
}

/**
 * Vor dem Gruppennamen im Kopf: die Profilkreise der Mitglieder, damit man sieht, aus welcher Gruppe die Karte kommt
 * (Maria, 2026-12-28, Karte „Wie soll eine Gruppenkarte zeigen, aus welcher Gruppe sie kommt?“: „Profilkreise der
 * Gruppe“). Wer dabei ist, steht darunter nur als Namen.
 */
function GroupFaces({ groupId, ring }: { groupId: string; ring: string }) {
  const { groups, users } = useStore();
  const members = groups.find((g) => g.id === groupId)?.members ?? [];
  if (!members.length) return null;
  return <Faces users={members.map((m) => users.find((u) => u.id === m.userId) ?? { id: m.userId, name: '', firstName: '' })} ring={ring} />;
}

/**
 * Bis zu vier kleine Profilkreise, überlappend, je mit Ring in der Kartenfarbe wie die Gesichter im Kopf des
 * Gruppenfeeds (GroupBar): So bleibt jeder Kreis und seine Initiale lesbar (Maria, 2026-12-28, Pin auf die Kreise im
 * Kopf: „deine Entwürfe sahen an dieser Stelle ein bisschen anders aus“).
 */
function Faces({ users, ring }: { users: User[]; ring: string }) {
  return (
    <View style={styles.faces}>
      {users.slice(0, 4).map((u, i) => (
        <View key={u.id} style={[styles.face, { borderColor: ring }, i > 0 && styles.faceOverlap]}>
          <Avatar user={u} diameter={22} badge={false} />
        </View>
      ))}
    </View>
  );
}

const userOf = (users: User[], p: GroupPerson): User => users.find((u) => u.id === p.userId) ?? { id: p.userId, name: p.name, firstName: p.name };

/** Aufgeklappt: Notiz, „Wer ist dabei“ mit Antwort, „Eingetragen von“ */
function GroupEntryDetail({ entry: e, me }: { entry: GroupEntry; me?: string }) {
  const { users } = useStore();
  const answerText = (p: GroupPerson) => (p.answer === 'yes' ? t('ist dabei') : p.answer === 'no' ? t('kann nicht') : t('noch offen'));
  return (
    <View style={cardStyles.detail}>
      {e.description ? <LinkedText value={e.description} style={cardStyles.detailText} /> : null}
      {e.people.length ? (
        <View style={styles.block}>
          <Text style={cardStyles.meta}>{t('Wer ist dabei')}</Text>
          {peopleInOrder(e.people, me).map((p) => (
            <View key={p.userId} style={styles.person}>
              <Avatar user={userOf(users, p)} diameter={28} badge={false} />
              <Text noTranslate style={[cardStyles.detailText, styles.flex]} numberOfLines={1}>
                {p.userId === me ? t('Du') : p.name}
              </Text>
              <Text style={cardStyles.sub}>{answerText(p)}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.block}>
        <Text style={cardStyles.meta}>{t('Eingetragen von')}</Text>
        <Text noTranslate style={cardStyles.detailText}>
          {e.createdBy === me ? t('Dir') : e.createdByName || t('einem früheren Mitglied')}
        </Text>
      </View>
    </View>
  );
}

/**
 * Wer an einem Tag keine Zeit hat, aus freigegebenen Kalendern: „Tom hat keine Zeit, 16:00 bis 17:30“, bei „Alle
 * Termine mit Titel“ „Lena: Zahnarzt, 9:00 bis 10:00“. Vorbei ist vorbei: Heute fallen beendete Zeiten weg.
 */
export function BusyLines({ slots, now }: { slots: BusySlot[]; now: Date | null }) {
  const clock = now ? `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}` : null;
  const open = slots.filter((s) => !clock || s.ends > clock);
  if (!open.length) return null;
  return (
    <View style={styles.busy}>
      {open.map((s) => (
        <Text key={`${s.userId}:${s.starts}`} noTranslate style={styles.busyLine}>
          {s.title
            ? t('{name}: {title}, {from} bis {until}', { name: s.name, title: s.title, from: s.starts, until: s.ends })
            : t('{name} hat keine Zeit, {from} bis {until}', { name: s.name, from: s.starts, until: s.ends })}
        </Text>
      ))}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    people: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
    faces: { flexDirection: 'row' },
    face: { borderRadius: 999, borderWidth: 2 },
    faceOverlap: { marginLeft: -8 },
    block: { gap: space[8] },
    person: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
    flex: { flex: 1 },
    busy: { gap: space[4] },
    busyLine: { ...text.caption, color: color.text.secondary },
  }),
);

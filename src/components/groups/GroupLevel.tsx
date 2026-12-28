import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { FieldGroup, Notice } from '@kiezcoins/ui/components/Content';
import { RadioGroup, RadioOption, SWITCH_ROW_PADDING } from '@kiezcoins/ui/components/Form';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { MAX_MEMBERS } from '../../data/groups';
import { answerJoin, loadJoinRequests, loadPublicGroup, requestJoin, requestJoinBlind, withdrawJoin, type JoinRequest, type PublicGroup } from '../../data/groupRequests';
import { errorText } from '../../data/remote';
import { loadMyCards } from '../../data/teamCards';
import { VISIBILITY_LABELS } from '../../data/showcase';
import { useStore } from '../../data/store';
import { GROUP_LEVEL_TEXT } from '../../data/privacy';
import { t } from '@kiezcoins/sprache/texts';
import type { Group, GroupVisibility } from '../../data/types';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';

/**
 * Stufen der Gruppe (Daria, 02.12.2026, Regel-Dokument S4, Migration 20261202000600). Dieselben Namen wie im
 * Schaufenster (VISIBILITY_LABELS), damit ein Wort überall dasselbe heißt. „Demokratisch“ gibt es für Gruppen nicht.
 * Der voreingestellte Eintrag „Konspirativ“ steht oben. Auswahl als Radiobutton-Gruppe mit Erklärsatz je Stufe.
 */
const LEVELS: GroupVisibility[] = ['hidden', 'invite'];
const LEVEL_TEXT = GROUP_LEVEL_TEXT;

/**
 * Abschnitt „Sichtbarkeit“ auf der Gruppenseite. Die Gründer:in wählt die Stufe, alle anderen sehen den Stand.
 * Bei „Etwas exklusiver“ stehen darunter für die Gründer:in die offenen Anfragen, wie die Anfragen im Schaufenster.
 */
export function GroupLevelSection({ group, isFounder }: { group: Group; isFounder: boolean }) {
  const { groupApi } = useStore();
  const [error, setError] = useState<string | null>(null);
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const level = group.visibility ?? 'hidden';
  // Eigene Visitenkarte mit Bezug zu dieser Gruppe? Dann der kleine Hinweis, was „Konspirativ“ für sie heißt (Daria,
  // 02.12.2026: „und das nur, wenn man eine Visitenkarte hat“)
  const { currentUserId } = useStore();
  const [hasCard, setHasCard] = useState(false);
  useEffect(() => {
    loadMyCards(currentUserId).then((cards) => setHasCard(!!cards?.some((c) => c.groupId === group.id)), () => setHasCard(false));
  }, [currentUserId, group.id]);
  const cardHint = !hasCard
    ? ''
    : level === 'hidden'
      ? ' ' + t('Deine Visitenkarte zu dieser Gruppe ist nicht erreichbar, solange die Gruppe konspirativ ist.')
      : ' ' + t('Bei „Konspirativ“ wäre Deine Visitenkarte zu dieser Gruppe nicht mehr erreichbar.');

  const reload = useCallback(() => {
    // Auch konspirative Gruppen bekommen Anfragen, über einen alten Link (Migration 20261202000700)
    if (isFounder) loadJoinRequests(group.id).then(setRequests);
    else setRequests([]);
  }, [group.id, isFounder]);
  useFocusEffect(reload);

  const choose = async (next: GroupVisibility) => {
    if (next === level) return;
    setError(null);
    try {
      await groupApi.setVisibility(group.id, next);
    } catch (e) {
      setError(errorText(e));
    }
  };
  const answer = async (userId: string, accept: boolean) => {
    setError(null);
    try {
      await answerJoin(group.id, userId, accept);
    } catch (e) {
      setError(errorText(e));
    }
    reload();
  };

  return (
    <>
      <FieldGroup heading label="Sichtbarkeit">
        {/* Ohne Stufe (Beispielmodus) steht der Stand ohne Auswahl da */}
        {isFounder && group.visibility ? (
          // Radiobutton-Gruppe wie im Schaufenster (Daria, 02.12.2026: „eher Radiobuttongruppe“); der Hinweis zur
          // eigenen Visitenkarte steht unter der gewählten Stufe
          <RadioGroup>
            {LEVELS.map((v) => (
              <RadioOption key={v} label={VISIBILITY_LABELS[v]} description={LEVEL_TEXT[v]} selected={v === level} onPress={() => choose(v)}>
                {cardHint ? <Text style={styles.note}>{cardHint.trim()}</Text> : null}
              </RadioOption>
            ))}
          </RadioGroup>
        ) : (
          <View style={styles.status}>
            <Text style={styles.statusLabel}>{VISIBILITY_LABELS[level]}</Text>
            <Text style={styles.note}>{LEVEL_TEXT[level] + cardHint}</Text>
            {/* Ohne Auswahl der Grund (Daria, 02.12.2026: „Hier ist sie switch ja gar net“, Regel wege-symmetrisch):
                Die Stufe stellt nur die Initiator:in ein (set_group_visibility). */}
            {!isFounder ? <Text style={styles.note}>{t('Die Stufe stellt die Gründer:in der Gruppe ein.')}</Text> : null}
          </View>
        )}
        {error ? <Notice variant="warning" message={error} onClose={() => setError(null)} /> : null}
      </FieldGroup>

      {requests.length ? (
        <FieldGroup heading label="Anfragen">
          {requests.map((r) => (
            <View key={r.userId} style={styles.row}>
              <Text noTranslate style={styles.name}>
                {r.handle}
              </Text>
              <Pressable onPress={() => answer(r.userId, false)} hitSlop={8} accessibilityRole="button">
                <Text style={styles.link}>Ablehnen</Text>
              </Pressable>
              <Button label="Annehmen" variant="secondary" onPress={() => answer(r.userId, true)} />
            </View>
          ))}
        </FieldGroup>
      ) : null}
    </>
  );
}

/**
 * Mitglied laut Datenbank, aber die Gruppe fehlt noch in der App: neu laden, bis sie da ist. `load` kann ein Ergebnis
 * verwerfen und später nachladen (Store, „Veraltete Ergebnisse verwerfen“), deshalb bis zu drei Versuche mit Pause.
 * Erst danach eine Meldung: Das liegt dann bei uns (Daria, 02.12.2026: Fehler bei uns ohne „Versuche es noch mal“).
 */
function MemberNotLoaded() {
  const { load, currentUserId, feedError } = useStore();
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    let stop = false;
    (async () => {
      for (let i = 0; i < 3 && !stop; i += 1) {
        await load(currentUserId);
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      if (!stop) setGaveUp(true);
    })();
    return () => {
      stop = true;
    };
  }, [load, currentUserId]);
  if (!gaveUp) return null;
  return (
    <Notice
      variant="warning"
      message={t('Du bist Mitglied, aber die Gruppe lässt sich gerade nicht laden. Das liegt bei uns, nicht an Dir.') + (feedError ? `\n${feedError}` : '')}
    />
  );
}

/**
 * Gruppenseite für alle, die nicht dabei sind (Daria, 02.12.2026). Bei „Etwas exklusiver“: Name, Motto, Zahl der
 * Mitglieder und „Beitritt anfragen“. Konspirativ oder unbekannt: derselbe Satz wie bisher, ohne zu verraten, ob es
 * die Gruppe gibt.
 */
export function GroupFromOutside({ id }: { id: string }) {
  const router = useRouter();
  const goBack = useGoBack();
  const [group, setGroup] = useState<PublicGroup | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const reload = useCallback(() => {
    loadPublicGroup(id).then(setGroup);
  }, [id]);
  useEffect(reload, [reload]);

  const act = async (run: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await run();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
    reload();
  };

  // Die Datenbank sagt „Mitglied“, die App kennt die Gruppe aber noch nicht: Direkt nach dem Beitritt über den
  // Einladungslink kann das Laden noch laufen (Daria, 12.12.2026: „Diese Gruppe gibt es nicht mehr …“ gleich nach dem
  // Beitritt). Dann lädt die App nach, die Gruppenseite erscheint, sobald die Gruppe da ist.
  if (group === undefined || group?.member) {
    return (
      <SubScreen title="Gruppe" navigation="back" onLeadingPress={goBack}>
        {group?.member ? <MemberNotLoaded /> : null}
      </SubScreen>
    );
  }
  // Konspirativ oder gelöscht (Daria, 02.12.2026): Wir sagen nicht, welches von beiden. „Ja“ schickt die Anfrage; gibt
  // es die Gruppe, landet sie bei der Gründer:in, sonst passiert still nichts.
  if (!group) {
    const ask = () =>
      act(async () => {
        await requestJoinBlind(id);
        setSent(true);
      });
    return (
      <SubScreen title="Gruppe" navigation="back" onLeadingPress={goBack}>
        <View style={styles.buttons}>
          <Notice
            message={
              sent
                ? 'Gibt es die Gruppe, liegt Deine Anfrage jetzt bei der Gründer:in. Nimmt sie an, bist Du dabei.'
                : 'Diese Gruppe gibt es nicht mehr, oder sie ist inzwischen privat. Möchtest Du trotzdem eine Beitrittsanfrage senden? Sie kommt an, wenn es die Gruppe noch gibt.'
            }
          />
          {sent ? null : (
            <>
              <Button label="Ja" busy={busy} onPress={ask} />
              <Button label="Nein" variant="secondary" onPress={goBack} />
            </>
          )}
          {error ? <Notice variant="warning" message={error} onClose={() => setError(null)} /> : null}
        </View>
      </SubScreen>
    );
  }
  const full = group.members >= MAX_MEMBERS;
  return (
    <SubScreen title={group.name} subtitle={group.motto} navigation="back" onLeadingPress={goBack}>
      <View style={styles.buttons}>
        <Notice
          message={
            full
              ? t('Die Gruppe ist voll. Eine Gruppe hat höchstens {MAX_MEMBERS} Mitglieder.', { MAX_MEMBERS })
              : t('Dieser Gruppe trittst Du auf Anfrage bei. Sie hat {members} von {MAX_MEMBERS} Mitgliedern. Was in der Gruppe passiert, siehst Du, sobald die Gründer:in annimmt.', {
                  members: group.members,
                  MAX_MEMBERS,
                })
          }
        />
        {group.requested ? (
          <>
            <Text style={styles.note}>Deine Anfrage ist unterwegs. Die Gründer:in meldet sich.</Text>
            <Button label="Anfrage zurückziehen" variant="secondary" busy={busy} onPress={() => act(() => withdrawJoin(id))} />
          </>
        ) : full ? null : (
          <Button label="Beitritt anfragen" busy={busy} onPress={() => act(() => requestJoin(id))} />
        )}
        <Button label="Ich habe einen Code" variant="ghost" onPress={() => router.push('/groups/join')} />
        {error ? <Notice variant="warning" message={error} onClose={() => setError(null)} /> : null}
      </View>
    </SubScreen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    buttons: { gap: space[8] },
    row: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
    name: { ...text.body, flex: 1, color: color.text.primary },
    link: { ...text.caption, color: color.text.secondary, textDecorationLine: 'underline' },
    note: { ...text.caption, color: color.text.secondary },
    // Stand ohne Auswahl wie eine Schalterzeile, wie bisher auf der Gruppenseite
    status: { gap: space[2], paddingVertical: SWITCH_ROW_PADDING },
    statusLabel: { ...text.body, color: color.text.primary },
  }),
);

import { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { useBeforeAfterStartForm } from '../../../components/compose/BeforeAfterForm';
import { GROUP_TYPES } from '../../../components/compose/ComposeSheet';
import { useComposeContent } from '../../../components/compose/compose';
import { useGroupPhotoForm } from '../../../components/compose/GroupPhotoForm';
import { useGroupTaskForm } from '../../../components/compose/GroupTaskForm';
import { TypeSwitch } from '../../../components/compose/TypeSwitch';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useStore } from '../../../data/store';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { WaitForData } from '../../../components/WaitForData';
import { useLook } from '@kiezcoins/ui/theme/look';

// Zurück führt hier dorthin, wo das Formular geöffnet wurde (meist die Gruppe), daher ohne Ziel im Knopf
const LEAVE = 'Nichts posten und zurück';

/**
 * Route `groups/[id]/task`: Gruppenaufgabe mit 1 bis 10 Edensteinen. Foto optional, Ort nur in öffentlichen Gruppen.
 * Der Schalter oben wechselt zur Me-Challenge oder zum Bild in dieser Gruppe (Daria, 27.10.2026), wie im Erstellen-Blatt über dem Feed.
 * Mit `copyOf` (aus „Deine Challenges“, „Kopie erstellen“) startet sie mit Foto, Titel, Text und Edensteinen einer alten Aufgabe.
 * Mit `draftId` (aus „Deine Challenges“, Entwürfe) bearbeitet sie einen Entwurf dieser Gruppe (Daria, 30.10.2026).
 * Dann gibt es Text, Bild und We-Challenge: Vorher-Nachher hat einen eigenen Entwurf mit Timer. Ein Rätsel-Entwurf öffnet
 * im Rätsel-Formular, ohne Wechsel der Art.
 */
export default function NewGroupTask() {
  useLook();
  const { copyOf, draftId } = useLocalSearchParams<{ copyOf?: string; draftId?: string }>();
  // Nur Entwurf oder Kopie brauchen geladene Daten, eine neue Aufgabe nicht
  return (
    <WaitForData title="We-Challenge erstellen" skip={!draftId && !copyOf}>
      <NewGroupTaskForm />
    </WaitForData>
  );
}

function NewGroupTaskForm() {
  const { id, copyOf, draftId } = useLocalSearchParams<{ id: string; copyOf?: string; draftId?: string }>();
  const router = useRouter();
  const goBack = useGoBack();
  const { allGroups: groups, challenges } = useStore();
  const group = groups.find((g) => g.id === id);
  const draft = draftId ? challenges.find((c) => c.id === draftId && c.status === 'draft') : undefined;
  const original = draft ?? (copyOf ? challenges.find((c) => c.id === copyOf) : undefined);
  // Ein Rätsel-Entwurf bleibt ein Rätsel: Beim Wechsel der Art gingen Frage und Lösung verloren
  const options = draft?.riddle ? [] : draft ? GROUP_TYPES.filter((o) => o.key !== 'before_after' && o.key !== 'riddle') : GROUP_TYPES;
  const [choice, setType] = useState<(typeof GROUP_TYPES)[number]['key']>(
    draft?.riddle ? 'riddle' : draft?.type === 'photo' ? (draft.pages?.length ? 'text' : 'photo') : 'task',
  );
  const type = draft?.riddle ? 'riddle' : options.some((o) => o.key === choice) ? choice : 'task';
  // Foto, Titel und Text bleiben beim Wechsel des Typs erhalten
  const shared = useComposeContent({ photo: original?.image, title: original?.title, text: original?.text });
  const participation = draft?.maxParticipants ? { max: draft.maxParticipants, mode: draft.joinMode ?? 'open' } : undefined;
  // Entwurf gespeichert: zurück, woher man kam
  const task = useGroupTaskForm(id, { edensteine: original?.edensteine, participation }, (taskId) => router.replace(`/challenge/${taskId}`), shared, goBack, draft, LEAVE);
  const photo = useGroupPhotoForm(id, (postId) => router.replace(`/challenge/${postId}`), shared, goBack, draft, false, LEAVE);
  const textPost = useGroupPhotoForm(id, (postId) => router.replace(`/challenge/${postId}`), shared, goBack, draft?.pages ? draft : undefined, true, LEAVE);
  // Rätsel (Daria, 12.12.2026), wie im Erstellen-Blatt
  const riddle = useGroupPhotoForm(id, (postId) => router.replace(`/challenge/${postId}`), shared, goBack, draft?.riddle ? draft : undefined, false, LEAVE, true);
  const ba = useBeforeAfterStartForm(id, (baId) => router.replace({ pathname: '/before-after/[id]', params: { id: baId } }), shared);
  const form = type === 'before_after' ? ba : type === 'photo' ? photo : type === 'text' ? textPost : type === 'riddle' ? riddle : task;
  return (
    <SubScreen
      title={type === 'photo' ? 'Bild posten' : type === 'text' ? 'Text posten' : type === 'riddle' ? 'Rätsel posten' : 'We-Challenge erstellen'}
      subtitle={group?.name}
      navigation="close"
      onLeadingPress={goBack}
      actions={form.button}
    >
      {options.length > 1 ? <TypeSwitch options={options} value={type} onChange={setType} /> : null}
      {form.fields}
    </SubScreen>
  );
}

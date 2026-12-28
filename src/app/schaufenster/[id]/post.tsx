import { useEffect, useState } from 'react';

import { Button } from '@kiezcoins/ui/components/Button';
import { Notice } from '@kiezcoins/ui/components/Content';
import { TextField } from '@kiezcoins/ui/components/Form';
import { PhotoPicker } from '../../../components/PhotoFields';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { CrosspostRow } from '../../../components/compose/CrosspostRow';
import { crosspostChallenge, EXCLUSIVE_PLATFORMS, loadCrosspostSelection, useCrosspostEnabled, type LivePlatform } from '../../../data/crosspost';
import { ShowcaseGroupSwitch } from '../../../components/compose/ShowcaseGroupRow';
import { clearShowcasePost, loadShowcase, setShowcasePost, setShowcasePostInGroup, type Showcase } from '../../../data/showcase';
import { useStore } from '../../../data/store';
import type { ImageSource } from '../../../data/types';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';
import { useShowcaseRouteId, withShowcaseRoute } from '../../../components/showcase/ShowcaseRoute';

/** Posts im Schaufenster bleiben 30 Tage offen, wie ein Bild im Kiez */
const DAYS = 30;

/**
 * Route `schaufenster/[id]/post` (Daria, 2026-11-10): Bild mit Titel und Text, ohne den Umweg über den Feed.
 * Für kiezcoins.de/schaufenster. Der Post landet im Schaufenster (attach_showcase_post über den Store).
 * Weiterposten wie im Erstellen-Blatt (Daria, 2026-11-13): Die Karte zeigt die Plattformen, die unter Funktionen an
 * sind; abwählen gilt nur für diesen Post. Nach dem Posten geht er im Hintergrund weiter.
 */
export default withShowcaseRoute(NewShowcasePost);

function NewShowcasePost() {
  useLook();
  // Id auch unter `/schaufenster/<kurzname>` (components/showcase/ShowcaseRoute.tsx)
  const id = useShowcaseRouteId();
  const goBack = useGoBack();
  const { currentUserId, createChallenge } = useStore();
  const [showcase, setShowcase] = useState<Showcase | null>(null);
  const [photo, setPhoto] = useState<ImageSource | undefined>();
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const crosspost = useCrosspostEnabled();
  const [crosspostOff, setCrosspostOff] = useState<LivePlatform[]>([]);
  // „Auch in unserer Gruppe posten“ (S10), startet aus
  const [inGroup, setInGroup] = useState(false);
  // Exklusives Schaufenster: Weiterposten nur nach Telegram (Daria, 2026-11-28)
  const exclusive = !!showcase && showcase.visibility !== 'public';

  useEffect(() => {
    loadShowcase(id, currentUserId).then((d) => setShowcase(d?.showcase ?? null));
  }, [id, currentUserId]);

  const publish = async () => {
    if (!showcase || !photo) return;
    setBusy(true);
    setFailed(null);
    setShowcasePost({ id: showcase.id, name: showcase.name, groupId: showcase.groupId });
    setShowcasePostInGroup(inGroup);
    try {
      const postId = await createChallenge({
        type: 'photo',
        title: title.trim(),
        text: text.trim(),
        location: showcase.address ?? showcase.kiez ?? showcase.name,
        photo,
        deadline: new Date(Date.now() + DAYS * 24 * 60 * 60 * 1000).toISOString(),
      });
      // Fehler stehen in crosspost_posts und stören das Posten nicht
      if (crosspost) {
        loadCrosspostSelection()
          .then((platforms) =>
            crosspostChallenge(
              postId,
              platforms.filter((p) => !crosspostOff.includes(p) && (!exclusive || EXCLUSIVE_PLATFORMS.includes(p))),
            ),
          )
          .catch(() => undefined);
      }
      goBack();
    } catch (error) {
      clearShowcasePost();
      setFailed((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SubScreen
      title="Post erstellen"
      subtitle={showcase?.name}
      navigation="back"
      onLeadingPress={goBack}
      actions={<Button label="Posten" busy={busy} disabled={!photo || !showcase} onPress={publish} />}
    >
      <PhotoPicker photo={photo} hint="Zeig, was es bei Euch gibt." onChange={setPhoto} title={{ value: title, onChange: setTitle, optional: true, maxLength: 80 }} />
      <TextField label="Text" multiline value={text} onChangeText={setText} maxLength={2000} />
      {showcase ? <ShowcaseGroupSwitch groupId={showcase.groupId} value={inGroup} onValueChange={setInGroup} /> : null}
      <CrosspostRow off={crosspostOff} onChange={setCrosspostOff} exclusive={exclusive} />
      {failed ? <Notice variant="warning" message={failed} /> : null}
    </SubScreen>
  );
}

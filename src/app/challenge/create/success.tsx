import { useLocalSearchParams, useRouter } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { ResultScreen } from '../../../components/Screen';
import { useStore } from '../../../data/store';
import { useLook } from '@kiezcoins/ui/theme/look';
import { feedHref } from '../../../lib/feedLink';

/** Route `challenge/create/success`. Figma: `challenge/create/success`. Texte nach Art des Beitrags (Daria, 30.10.2026). */
export default function CreateSuccess() {
  useLook();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { challenges } = useStore();
  const post = challenges.find((c) => c.id === id);
  const isPhoto = post?.type === 'photo';
  const isText = !!post?.pages?.length;
  const title = post?.private
    ? isText
      ? 'Dein Text ist gespeichert'
      : 'Dein Bild ist gespeichert'
    : isText
      ? 'Dein Text ist online'
      : isPhoto
        ? 'Dein Bild ist online'
        : 'Nice, 1 Challenge gepostet!';
  const message = post?.private
    ? 'Es liegt in Deinem privaten Bereich. Nur Du siehst es.'
    : isPhoto
      ? 'Wir zeigen es den Nachbar:innen in Deinem Kiez.'
      : 'Wir zeigen sie den Nachbar:innen in Deinem Kiez.';

  return (
    <ResultScreen
      mood="high"
      title={title}
      message={message}
      onFeedPress={() => router.dismissTo(feedHref())}
      actions={
        // In den Feed, in den Reiter mit dem neuen Post (Daria, 07.11.2026), nicht in die Einzelansicht
        <Button
          label="Im Feed ansehen"
          onPress={() =>
            router.dismissTo(
              feedHref({
                reiter: post?.private ? 'privat' : post?.groupId ? 'gruppen' : 'kiez',
                ...(post?.groupId ? { gruppe: post.groupId } : {}),
                neu: id,
              }),
            )
          }
        />
      }
    />
  );
}

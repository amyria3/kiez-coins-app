import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { Notice } from '../../../components/Content';
import { SubScreen } from '../../../components/Screen';
import { BusinessCard } from '../../../components/showcase/BusinessCard';
import { cardOrigin } from '../../../data/cardActions.mjs';
import { cleanCardKey } from '../../../data/cardOnly.mjs';
import {
  hasDigitalCard,
  acceptsFriends,
  addCardFields,
  follow,
  loadShowcase,
  requestShowcaseFriend,
  type Showcase,
  type ShowcaseAccess,
  type ShowcaseFriendResult,
} from '../../../data/showcase';
import { countShowcaseVisit } from '../../../data/showcaseCard';
import { loadTeamCardByKey, withPerson } from '../../../data/teamCards';
import { TeamCards } from '../../../components/showcase/TeamCards';
import { useStore } from '../../../data/store';
import { t } from '../../../data/texts';
import { useGoBack } from '../../../lib/goBack';
import { color } from '../../../theme/tokens';
import { useLook } from '../../../theme/look';
import { useShowcaseRouteId, withShowcaseRoute } from '../../../components/showcase/ShowcaseRoute';

/**
 * Route `schaufenster/[id]/visitenkarte`: die Digitale Visitenkarte in der App (2026-11-23). Oben dieselbe Vorschau
 * wie in der Linkvorschau der Messenger, darunter die Weiterleitungsoptionen (components/showcase/CardActions.tsx,
 * Regel in data/cardActions.mjs).
 * - Team: weitergeben (Teilen, Link kopieren, QR-Code, Mail) und Kontakte von Hand eintragen.
 * - Mitglieder: Kontakt speichern, Kontakt schicken oder tauschen (Name und Mail aus dem Profil), folgen, anfreunden.
 * `?von=schaufenster` heißt: aus dem Schaufenster gekommen, dann führt der letzte Knopf dorthin zurück. `?via=karte`
 * heißt: über den QR-Code der Karte gekommen. `?k=` ist der Schlüssel der Karte: Damit sehen auch Angemeldete außerhalb des
 * Teams die Angaben, die nur auf der Karte stehen (Daria, 2026-12-01, Migration 20261201000700). Gäste ohne Anmeldung sehen dieselbe Karte unter `s/[slug]/visitenkarte`.
 * Die Druckbare Visitenkarte hat ihren eigenen Bildschirm (`schaufenster/[id]/druck`).
 */
export default withShowcaseRoute(ShowcaseBusinessCard);

function ShowcaseBusinessCard() {
  useLook();
  const { von, via, k, person } = useLocalSearchParams<{ von?: string; via?: string; k?: string; person?: string }>();
  // Id auch unter `/schaufenster/<kurzname>` (components/showcase/ShowcaseRoute.tsx)
  const id = useShowcaseRouteId();
  const key = cleanCardKey(k);
  const router = useRouter();
  const goBack = useGoBack();
  const { currentUserId } = useStore();
  const [data, setData] = useState<{ showcase: Showcase; access: ShowcaseAccess } | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [friendable, setFriendable] = useState(false);
  const [friendResult, setFriendResult] = useState<ShowcaseFriendResult | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);

  const reload = useCallback(() => {
    const load = async () => {
      const d = await loadShowcase(id, currentUserId);
      if (!d) return d;
      // Personenkarte (Daria, 2026-12-01): Der Schlüssel entscheidet; er muss zu diesem Schaufenster gehören
      const card = person && key ? await loadTeamCardByKey(key) : null;
      const found = card && 'person' in card && card.showcaseSlug === d.showcase.slug ? card.person : null;
      const showcase = key && !d.access.team && (!person || found) ? await addCardFields(d.showcase, key) : d.showcase;
      return { ...d, showcase: withPerson(showcase, found) };
    };
    load().then(setData, () => setData(null));
  }, [id, currentUserId, key, person]);
  useFocusEffect(reload);

  useEffect(() => {
    if (!currentUserId || !id) return;
    acceptsFriends(id).then(setFriendable, () => setFriendable(false));
  }, [currentUserId, id]);

  // Aufruf der Digitalen Visitenkarte zählt einmal pro Öffnen; das Team zählt bei sich nicht mit (prüft die Datenbank)
  const counted = useRef(false);
  useEffect(() => {
    if (!data || counted.current || data.access.team) return;
    counted.current = true;
    countShowcaseVisit(data.showcase.slug, 'card');
  }, [data]);

  if (data === undefined) {
    return (
      <SubScreen title="Digitale Visitenkarte" navigation="back" onLeadingPress={goBack}>
        <ActivityIndicator color={color.text.secondary} />
      </SubScreen>
    );
  }
  const shareable = !!data && hasDigitalCard(data.showcase);
  if (!data || !shareable) {
    return (
      <SubScreen title="Digitale Visitenkarte" navigation="back" onLeadingPress={goBack}>
        <Notice
          message={
            data?.access.team && data.showcase.switches.karte === false
              ? 'Die Digitale Visitenkarte ist ausgeschaltet. Einschalten kannst Du sie auf der Seite „Schaufenster“ unter „Funktionen“.'
              : data?.access.team
              ? 'Die Digitale Visitenkarte gibt es, sobald Dein Schaufenster öffentlich und online ist. Öffentlich wird es auf der Seite „Schaufenster“ mit dem Schalter „Für alle sichtbar, auch im Web“.'
              : 'Zu diesem Schaufenster gibt es gerade keine Digitale Visitenkarte.'
          }
        />
      </SubScreen>
    );
  }

  const { showcase: s, access } = data;
  const team = access.team;
  const origin = team ? 'manage' : cardOrigin({ via, von });

  const toggleFollow = async () => {
    setBusy(true);
    const ok = await follow(s.id, true);
    setBusy(false);
    if (ok) setNotice({ ok: true, message: t('Du folgst jetzt {name}.', { name: s.name }) });
    reload();
  };
  const befriend = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const result = await requestShowcaseFriend(s.id);
      setFriendResult(result);
      if (result === 'sent') setNotice({ ok: true, message: t('Deine Freundschaftsanfrage an {name} ist unterwegs.', { name: s.name }) });
      if (result === 'friends') setNotice({ ok: true, message: t('Du bist jetzt mit {name} befreundet.', { name: s.name }) });
    } catch (error) {
      setNotice({ ok: false, message: (error as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const toShowcase = () => {
    if (origin === 'showcase' && router.canGoBack()) router.back();
    else router.push({ pathname: '/schaufenster/[id]', params: { id: s.id } });
  };

  return (
    <SubScreen title="Digitale Visitenkarte" navigation="back" onLeadingPress={goBack}>
      <BusinessCard
        showcase={s}
        viewer={team ? 'team' : 'member'}
        origin={origin}
        following={access.following}
        canBefriend={friendable && !access.founder && friendResult === null}
        busy={busy}
        onFollow={toggleFollow}
        onBefriend={befriend}
        onShowcase={toShowcase}
        notice={notice ? <Notice variant={notice.ok ? undefined : 'warning'} message={notice.message} onClose={() => setNotice(null)} /> : null}
        teamNote={s.person ? t('So sieht die Visitenkarte von {name} aus.', { name: s.person.name }) : undefined}
        after={team && !s.person ? <TeamCards showcaseId={s.id} userId={currentUserId} founder={access.founder} /> : null}
      />
    </SubScreen>
  );
}


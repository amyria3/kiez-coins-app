import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { Notice } from '@kiezcoins/ui/components/Content';
import { BadgeButton } from '@kiezcoins/ui/components/ListToggle';
import { ActionSet, resolveActions } from '@kiezcoins/ui/components/ActionMenu';
import { digitalCardHead } from '@kiezcoins/ui/lib/actions';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { PageTabBar } from '../../../components/TabBar';
import { BusinessCard } from '../../../components/showcase/BusinessCard';
import { StaleCardLink } from '../../../components/showcase/StaleCardLink';
import { SeenBecause } from '../../../components/showcase/SeenBecause';
import { CardFanBar, useCardFan } from '../../../components/showcase/CardActions';
import { useDesktop } from '@kiezcoins/ui/theme/layout';
import { cardOrigin } from '../../../data/cardActions.mjs';
import { cleanCardKey } from '../../../data/cardOnly.mjs';
import {
  cardShareable,
  acceptsFriends,
  addCardFields,
  follow,
  loadShowcase,
  rememberOwnShowcase,
  requestShowcaseFriend,
  type Showcase,
  type ShowcaseAccess,
  type ShowcaseFriendResult,
  withGuestCard,
} from '../../../data/showcase';
import { countShowcaseVisit } from '../../../data/showcaseCard';
import { loadOwnTeamCard, loadTeamCardByKey, withPerson } from '../../../data/teamCards';
import { useStore } from '../../../data/store';
import { t } from '@kiezcoins/sprache/texts';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { color, space, themed } from '@kiezcoins/ui/theme/tokens';
import { useLook } from '@kiezcoins/ui/theme/look';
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
  // Fächer am Handy: ein Knopf fest über der Leiste, die übrigen fächern auf (Daria, 01.12.2026)
  const fan = useCardFan();
  const { desktop } = useDesktop();
  // Eigene Karte im Team: entscheidet im Menü „Visitenkarte verwalten“ zwischen Öffnen und Anlegen
  const [ownCard, setOwnCard] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    if (!data?.access.team || !currentUserId) return;
    loadOwnTeamCard(data.showcase.id, currentUserId).then((c) => setOwnCard(c === undefined ? undefined : !!c), () => setOwnCard(undefined));
  }, [data, currentUserId]);

  const reload = useCallback(() => {
    const load = async () => {
      const d = await loadShowcase(id, currentUserId);
      if (!d) return d;
      // Personenkarte (Daria, 2026-12-01): Der Schlüssel entscheidet; er muss zu diesem Schaufenster gehören
      const card = person && key ? await loadTeamCardByKey(key) : null;
      const match = card && 'person' in card && card.showcaseSlug === d.showcase.slug ? card : null;
      const found = match?.person ?? null;
      // Mit Link mindestens die Karte, die ein Gast damit sieht, dazu, was die eigene Rolle sieht (Maria Arkadieff,
      // 2026-12-09, Fund 4)
      const showcase = key && !d.access.team && (!person || found) ? await addCardFields(await withGuestCard(d.showcase, key), key) : d.showcase;
      return { ...d, showcase: { ...withPerson(showcase, found), cardTemporary: !!(showcase.cardTemporary || match?.temporary) } };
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
  const shareable = !!data && cardShareable(data.showcase);
  if (!data || !shareable) {
    // Fürs Team ein Knopf direkt zur Seite „Schaufenster“, statt nur den Weg zu beschreiben (Daria, 02.12.2026:
    // „‚Schaufenster verwalten‘ als Button“). Die Seite öffnet dieses Schaufenster, falls es mehrere gibt.
    const manage = data?.access.team ? (
      <Button
        label="Schaufenster verwalten"
        onPress={() => {
          rememberOwnShowcase(data.showcase.id);
          router.push('/schaufenster');
        }}
      />
    ) : undefined;
    return (
      <SubScreen title="Digitale Visitenkarte" navigation="back" onLeadingPress={goBack} actions={manage}>
        <Notice
          message={
            data?.access.team && data.showcase.switches.karte === false
              ? 'Die Digitale Visitenkarte ist ausgeschaltet. Du kannst sie auf der Seite „Schaufenster“ unter „Funktionen“ einschalten.'
              : data?.access.team
              ? // Mit Namen, damit klar ist, welches der eigenen Schaufenster gemeint ist (Wechsel darüber)
                t('Die Digitale Visitenkarte von „{name}“ gibt es, sobald das Schaufenster öffentlich und online ist. Öffentlich wird es mit der Sichtbarkeit „Demokratisch“.', { name: data.showcase.name })
              : 'Zu diesem Schaufenster gibt es gerade keine Digitale Visitenkarte.'
          }
        />
        {/* Ohne Karte des Schaufensters bleibt die eigene (Daria, 02.12.2026: „es muss eine Alternative da stehen“) */}
        {data?.access.team ? (
          <View style={styles.alternative}>
            <BadgeButton label="Deine Visitenkarte" icon="business-card" onPress={() => router.push({ pathname: '/schaufenster/[id]/meine-karte', params: { id: data.showcase.id } })} />
          </View>
        ) : null}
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

  // Rechts oben wie am Schaufenster (Daria, 01.12.2026: „Beim Schaufenster oben konnte ich es über den Stift ändern
  // und über Einstellungen einstellen. Hier kann ich nix“): Stift bearbeitet die Inhalte direkt (nur Gründer:in), drei
  // Punkte öffnen das Menü mit dem Rest. Weitergeben steht darunter, getrennt vom Verwalten.
  // Einträge aus data/actions.ts (digitalCardHead), Stift und Punkte nach der Regel in ActionSet
  const manage =
    team && !s.person
      ? resolveActions(digitalCardHead({ founder: access.founder, ownCard }), {
          editAll: () => router.push({ pathname: '/schaufenster/[id]/bearbeiten', params: { id: s.id } }),
          ownCard: () => router.push({ pathname: '/schaufenster/[id]/meine-karte', params: { id: s.id } }),
          createOwnCard: () => router.push({ pathname: '/schaufenster/[id]/meine-karte', params: { id: s.id } }),
          printCard: () => router.push({ pathname: '/schaufenster/[id]/druck', params: { id: s.id } }),
          settings: () => router.push('/schaufenster'),
        })
      : [];

  const cardProps = {
    showcase: s,
    viewer: team ? ('team' as const) : ('member' as const),
    origin,
    following: access.following,
    canBefriend: friendable && !access.founder && friendResult === null,
    busy,
    onFollow: toggleFollow,
    onBefriend: befriend,
    onShowcase: toShowcase,
  };

  return (
    <SubScreen
      title="Digitale Visitenkarte"
      navigation="back"
      onLeadingPress={goBack}
      // Untere Leiste bleibt (Daria, 01.12.2026: „Schnellmenu nicht komplett ausblenden“)
      tabBar={
        <>
          {desktop ? null : <CardFanBar {...cardProps} fan={fan} />}
          <PageTabBar here={{ kind: 'card', id: s.id }} />
        </>
      }
      trailing={
        manage.length ? (
          <ActionSet ink={color.text.primary} items={manage} label="Visitenkarte verwalten" editLabel="Alle Inhalte bearbeiten" style={styles.head} />
        ) : undefined
      }
    >
      <BusinessCard
        {...cardProps}
        fan={desktop ? undefined : fan}
        notice={
          <>
            {/* Warum hier ausgeblendete Angaben stehen (Daria, 03.12.2026); Personenkarten zeigt die Seite über den Schlüssel */}
            {s.person ? null : <SeenBecause showcase={s} role={access.founder ? 'founder' : team ? 'team' : 'member'} />}
            {notice ? <Notice variant={notice.ok ? undefined : 'warning'} message={notice.message} onClose={() => setNotice(null)} /> : null}
            {key ? <StaleCardLink cardKey={key} temporary={s.cardTemporary} /> : null}
          </>
        }
        // Ansicht der Karte: nur Karte und Weitergeben, das Verwalten steht rechts oben (Daria, 01.12.2026)
        teamNote={null}
      />
    </SubScreen>
  );
}

// Wie die Kopfzeile des Schaufensters (schaufenster/[id]/index.tsx, `headActions`)
const styles = themed(() => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', marginRight: space[4] },
  alternative: { alignItems: 'center', marginTop: space[20] },
}));

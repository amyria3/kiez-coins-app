import { useCallback, useState } from 'react';
import { Redirect, useFocusEffect, useLocalSearchParams } from 'expo-router';

import { upcomingCalendarEvents, type CalendarEvent } from '@kiezcoins/daten/data/calendar';
import { travelKey, type Travel } from '@kiezcoins/daten/data/travel';
import { loadTravelTimes } from '@kiezcoins/daten/data/travelTimes';
import { useSession } from '@kiezcoins/daten/lib/session';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { useLook } from '@kiezcoins/ui/theme/look';
import { EventDetail, eventWhen } from '../components/EventDetail';

/** Termin aus einem verbundenen Kalender, geöffnet (Blatt G, Handy). Am Desktop steht dasselbe rechts im Kalender. */
export default function EventPage() {
  useLook();
  const goBack = useGoBack();
  const { session, loading } = useSession();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [state, setState] = useState<{ e: CalendarEvent | null; travel?: Travel } | null>(null);
  const load = useCallback(() => {
    if (!id) return;
    void Promise.all([upcomingCalendarEvents(14, { cancelled: true }).catch(() => []), loadTravelTimes()]).then(([events, travel]) =>
      setState({ e: events.find((x) => x.id === id) ?? null, travel: travel.get(travelKey('calendar', id)) }),
    );
  }, [id]);
  useFocusEffect(load);

  if (loading) return null;
  if (!session) return <Redirect href="/willkommen" />;
  // Ohne id (Link unvollständig) zurück zum Tag statt einer leeren Seite, wie /eintrag (2026-12-30)
  if (!id) return <Redirect href="/" />;
  if (state && !state.e) return <Redirect href="/" />;
  const e = state?.e;
  return (
    <SubScreen
      title={e?.title ?? ''}
      subtitle={e ? eventWhen(e) : undefined}
      navigation="back"
      onLeadingPress={goBack}
      backLabel="Zurück zu Tag"
      column={DESKTOP_MENU_WIDTH}
    >
      {e ? <EventDetail e={e} travel={state?.travel} myEmail={session.user.email} /> : null}
    </SubScreen>
  );
}

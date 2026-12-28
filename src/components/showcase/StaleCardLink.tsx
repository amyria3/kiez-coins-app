import { useEffect, useState } from 'react';
import { Notice } from '@kiezcoins/ui/components/Content';
import { openCardLink, type CardLinkState } from '../../data/cardLink';
import { FIRST_DEVICE_CARD_LINK, STALE_CARD_LINK, OTHER_DEVICE_CARD_LINK } from '../../data/privacy';
import { t } from '@kiezcoins/sprache/texts';

/**
 * Hinweis über der Digitalen Visitenkarte, wenn ihr Link nicht mehr alles zeigt (Maria Arkadieff, 09.12.2026: „wenn die
 * Person eine Nummer erwartet hat und hier nicht sehen kann, dann sollte sie einen Hinweis bekommen“): Der Link ist
 * älter als 2 Std., oder er wurde zuerst auf einem anderen Gerät geöffnet (Migration 20261209000900). Geprüft wird nur
 * der Link, nicht, ob die Karte etwas ausblendet. Ohne Link oder ohne Antwort: nichts.
 * Auf dem ersten Gerät in den 2 Std. (Maria Arkadieff, 2026-12-09): ein Hinweis, dass einige Angaben nur hier und nur
 * jetzt zu sehen sind, wenn die Karte dadurch wirklich mehr zeigt (`temporary`, aus loadTeamCardByKey bzw.
 * addCardFields).
 */
export function StaleCardLink({ cardKey, temporary = false }: { cardKey: string | undefined; temporary?: boolean }) {
  const [state, setState] = useState<CardLinkState | null>(null);
  useEffect(() => {
    let live = true;
    setState(null);
    openCardLink(cardKey).then((r) => live && setState(r.state), () => live && setState(null));
    return () => {
      live = false;
    };
  }, [cardKey]);
  if (state === 'alles' && temporary) return <Notice message={t(FIRST_DEVICE_CARD_LINK)} />;
  if (state === 'abgelaufen') return <Notice message={t(STALE_CARD_LINK)} />;
  if (state === 'anderes_geraet') return <Notice message={t(OTHER_DEVICE_CARD_LINK)} />;
  return null;
}

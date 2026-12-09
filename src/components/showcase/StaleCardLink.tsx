import { useEffect, useState } from 'react';
import { Notice } from '../Content';
import { openCardLink, type CardLinkState } from '../../data/cardLink';
import { STALE_CARD_LINK, OTHER_DEVICE_CARD_LINK } from '../../data/privacy';
import { t } from '../../data/texts';

/**
 * Hinweis über der Digitalen Visitenkarte, wenn ihr Link nicht mehr alles zeigt (Maria Arkadieff, 09.12.2026: „wenn die
 * Person eine Nummer erwartet hat und hier nicht sehen kann, dann sollte sie einen Hinweis bekommen“): Der Link ist
 * älter als 2 Std., oder er wurde zuerst auf einem anderen Gerät geöffnet (Migration 20261209000900). Geprüft wird nur
 * der Link, nicht, ob die Karte etwas ausblendet. Ohne Link oder ohne Antwort: nichts.
 */
export function StaleCardLink({ cardKey }: { cardKey: string | undefined }) {
  const [state, setState] = useState<CardLinkState | null>(null);
  useEffect(() => {
    let live = true;
    setState(null);
    openCardLink(cardKey).then((r) => live && setState(r.state), () => live && setState(null));
    return () => {
      live = false;
    };
  }, [cardKey]);
  if (state === 'abgelaufen') return <Notice message={t(STALE_CARD_LINK)} />;
  if (state === 'anderes_geraet') return <Notice message={t(OTHER_DEVICE_CARD_LINK)} />;
  return null;
}

import { useEffect, useState } from 'react';
import { Notice } from '../Content';
import { loadCardLinkFresh } from '../../data/teamCards';
import { STALE_CARD_LINK } from '../../data/privacy';
import { t } from '../../data/texts';

/**
 * Hinweis über der Digitalen Visitenkarte, wenn ihr Link älter als 2 Std. ist (Maria Arkadieff, 09.12.2026: „wenn die
 * Person eine Nummer erwartet hat und hier nicht sehen kann, dann sollte sie einen Hinweis bekommen“). Geprüft wird
 * nur das Alter des Links, nicht, ob die Karte etwas ausblendet. Ohne Link oder ohne Antwort: nichts.
 */
export function StaleCardLink({ cardKey }: { cardKey: string | undefined }) {
  const [fresh, setFresh] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    setFresh(null);
    loadCardLinkFresh(cardKey).then((f) => live && setFresh(f), () => live && setFresh(null));
    return () => {
      live = false;
    };
  }, [cardKey]);
  return fresh === false ? <Notice message={t(STALE_CARD_LINK)} /> : null;
}

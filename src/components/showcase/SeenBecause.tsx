import { hiddenWhat, seenBecause, type ViewerRole } from '../../data/privacy';
import type { Showcase } from '../../data/showcase';
import { t } from '@kiezcoins/sprache/texts';
import { Notice } from '@kiezcoins/ui/components/Content';

/**
 * Hinweis bei Karte oder Schaufenster, sobald dort Angaben stehen, die für die Öffentlichkeit ausgeblendet sind (Daria,
 * 03.12.2026: „Du siehst die Telefonnummer und die Email in diesem Fenster, weil Du berechtigt bist. Du bist:
 * Eigentümerin“). Satz und Rollen aus data/privacy.ts. Was ausgeblendet ist, kennt die App nur bei Berechtigten: bei
 * der eigenen Karte (`person.hidden`) und bei Mitgliedern der Gruppe (`cardOnly`, showcase_private). Steht nichts
 * Ausgeblendetes da, erscheint nichts.
 */
export function SeenBecause({ showcase: s, role, name }: { showcase: Showcase; role: ViewerRole; name?: string }) {
  const what = s.person
    ? hiddenWhat(
        { email: !!s.person.email?.trim(), phone: !!s.person.phone?.trim() },
        s.person.hidden ?? [],
        (s.person.hiddenLinks ?? []).filter((l) => s.person!.links.includes(l)).length,
        t,
      )
    : s.cardReady
      ? hiddenWhat(
          { address: !!s.address?.trim(), email: !!s.email?.trim(), phone: !!s.phone?.trim() },
          s.cardOnly,
          s.cardOnlyLinks.filter((l) => s.links.includes(l)).length,
          t,
        )
      : [];
  const message = seenBecause(what, role, name ?? s.name, t);
  return message ? <Notice message={message} /> : null;
}

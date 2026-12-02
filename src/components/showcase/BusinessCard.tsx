import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { t } from '../../data/texts';
import { themed, color, space, text } from '../../theme/tokens';
import { Text } from '../T';
import { useDesktop } from '../../theme/layout';
import { CARD_FAN_SPACE, CardFanInline, useCardFan, type CardActionsProps, type CardFanState } from './CardActions';
import { DigitalCard } from './DigitalCard';

type Props = CardActionsProps & {
  /** Hinweis unter der Karte, z. B. nach „Folgen“ */
  notice?: ReactNode;
  /** Desktop (Daria, 2026-11-28): Karte links in 620 px, Hinweis und Knöpfe rechts daneben in 340 px, 40 px Abstand */
  wide?: boolean;
  /**
   * Hinweis fürs Team über den Knöpfen. Standard: der Weg zu „Inhalte bearbeiten“, nur unter „Schaufenster verwalten“
   * sinnvoll. `null` lässt ihn weg: In der Ansicht der Karte stehen nur Karte und Weitergeben (Daria, 01.12.2026).
   */
  teamNote?: string | null;
  /** Unter den Knöpfen */
  after?: ReactNode;
  /**
   * Fächer am Handy (Daria, 01.12.2026): Die Knöpfe stehen dann fest über der unteren Leiste (CardFanBar in `tabBar`
   * der Seite), hier nur, was eine Option aufklappt, und Platz für den festen Knopf.
   */
  fan?: CardFanState;
};

/**
 * Die Digitale Visitenkarte mit ihren Knöpfen, überall gleich (Daria, 2026-11-23: „Still not the same component“):
 * in der Schaufenster-Übersicht, unter `schaufenster/[id]/visitenkarte` und für Gäste unter `s/[slug]/visitenkarte`.
 * Karte, Hinweis fürs Team, Abstände und Knöpfe kommen nur von hier. Welche Knöpfe erscheinen, entscheidet
 * data/cardActions.mjs nach Betrachter:in und Herkunft.
 */
export function BusinessCard({ notice, wide, teamNote, after, fan, ...actions }: Props) {
  const { desktop } = useDesktop();
  // Weitergeben ist überall derselbe Fan, am Handy wie am Desktop und auf der Gästeseite (Daria, 02.12.2026: „Es soll
  // nicht 2 oder mehr Elemente mit ähnlicher Funktion oder Aufbau geben“). Ohne festen Fan der Seite steht er hier in
  // der Seite. Am Desktop beim Öffnen schon aufgefächert: Dort ist Platz, alle Möglichkeiten auf einen Blick zu zeigen.
  const ownFan = useCardFan(desktop);
  const side = (
    <>
      {actions.viewer === 'team' && teamNote !== null ? (
        <Text style={styles.body}>
          {teamNote ?? t('So sieht Eure Digitale Visitenkarte aus. Ändern kannst Du die Angaben unter „Inhalte bearbeiten“.')}
        </Text>
      ) : null}
      {notice}
      {/* Mit Fan: die gewählte Option samt Hauptknopf hier in der Seite, sonst nur der feste Knopf (CardFanBar) */}
      {fan ? (
        <CardFanInline {...actions} fan={fan} />
      ) : desktop && !wide ? (
        // Am Desktop unter der Karte: 320 breit und mittig zur Karte, nicht an deren linker Kante (Daria, 02.12.2026:
        // „Buttons eher zentrieren“)
        <View style={styles.column}>
          <CardFanInline {...actions} fan={ownFan} always />
        </View>
      ) : (
        <CardFanInline {...actions} fan={ownFan} always />
      )}
      {after}
      {fan && !fan.panel ? <View style={{ height: CARD_FAN_SPACE }} /> : null}
    </>
  );
  if (wide) {
    return (
      <View style={styles.wide}>
        <View style={styles.wideCard}>
          <DigitalCard showcase={actions.showcase} />
        </View>
        <View style={styles.wideSide}>{side}</View>
      </View>
    );
  }
  return (
    <View style={styles.page}>
      <DigitalCard showcase={actions.showcase} />
      {side}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  page: { gap: space[24] },
  // Spaltenbreiten wie die Desktop-Fassung der App und kiezcoins.de/s/<kurzname> (WEB_WIDE_MAX_WIDTH)
  wide: { flexDirection: 'row', alignItems: 'flex-start', gap: space[40] },
  wideCard: { flex: 1, maxWidth: 620 },
  wideSide: { width: 340, gap: space[24] },
  column: { width: 320, maxWidth: '100%', alignSelf: 'center' },
  body: { ...text.body, color: color.text.primary },
}));

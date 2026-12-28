import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { Explanation, FieldGroup, Notice, QuestionHint } from '@kiezcoins/ui/components/Content';
import { CheckOption } from '@kiezcoins/ui/components/Form';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { SortableList } from '@kiezcoins/ui/components/SortableList';
import { Text } from '@kiezcoins/ui/components/T';
import { WEB_APP_URL } from '../../../data/groups';
import { loadShowcase, printableCard, type Showcase } from '../../../data/showcase';
import { PRINT_CARD_LINK } from '../../../data/privacy';
import { useStore } from '../../../data/store';
import { t } from '@kiezcoins/sprache/texts';
import { CARD_H, CARD_W, cardData, downloadCard, drawBusinessCard, printCard, printLink, servicesPlain, type CardSides } from '../../../lib/businessCard';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { themed, color, radius, space, text } from '@kiezcoins/ui/theme/tokens';
import { useLook } from '@kiezcoins/ui/theme/look';
import { useShowcaseRouteId, withShowcaseRoute } from '../../../components/showcase/ShowcaseRoute';

const web = Platform.OS === 'web';

/**
 * Route `schaufenster/[id]/druck`: die Druckbare Visitenkarte als PDF (2026-11-23), abgesetzt von der Digitalen
 * Visitenkarte mit ihren Weiterleitungsoptionen. Vorder- und Rückseite im Format 85 × 55 mm, Herunterladen als Bilder
 * und Drucken oder als PDF sichern, am Rechner und am Handy. Die Karte wird im Browser gezeichnet
 * (lib/businessCardCanvas.ts); in der Android-App öffnet der Knopf dieselbe Seite im Browser. Nur fürs Team.
 *
 * „Auf der Druckbaren Visitenkarte zeigen“ (Daria, 2026-11-23): Häkchen bei Services (vorne) und Links (hinten).
 * Vorausgewählt sind die ersten Einträge der Liste, so viele wie ganz auf die Karte passen. Die Reihenfolge der Links kommt
 * aus „Inhalte bearbeiten“; Links und Services lassen sich hier am Griff mit drei Strichen nur für die Karte
 * umsortieren (2026-11-28). Ist eine Seite voll, sind weitere Häkchen gesperrt, und eine Frage erklärt warum. Passt eine
 * Auswahl trotzdem nicht ganz (lange Einträge brauchen zwei Zeilen), sagt der Bildschirm, was fehlt.
 */
export default withShowcaseRoute(PrintableBusinessCard);

function PrintableBusinessCard() {
  useLook();
  // Id auch unter `/schaufenster/<kurzname>` (components/showcase/ShowcaseRoute.tsx)
  const id = useShowcaseRouteId();
  const goBack = useGoBack();
  const { currentUserId } = useStore();
  const [showcase, setShowcase] = useState<Showcase | null | undefined>(undefined);
  const [team, setTeam] = useState(false);
  const [founder, setFounder] = useState(false);
  // QR-Code mit neuem Link wie beim Teilen (printableCard); bis dahin keine Vorschau
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [sides, setSides] = useState<CardSides | null>(null);
  const [preview, setPreview] = useState<{ front: string; back: string } | null>(null);
  // Auswahl je Eintrag; null, bis die erste Zeichnung zeigt, wie viel passt
  const [linkOn, setLinkOn] = useState<boolean[] | null>(null);
  const [serviceOn, setServiceOn] = useState<boolean[] | null>(null);
  // Reihenfolge der Links und Services nur für die Druckbare Visitenkarte (Daria, 2026-11-28: „Reihenfolge hier anpassen“,
  // „auch Services sortieren“). Anfangs wie unter „Inhalte bearbeiten“; die Seite und die Digitale Visitenkarte bleiben,
  // wie sie sind. `linkOn`/`serviceOn` gelten je Eintrag in der Reihenfolge aus „Inhalte bearbeiten“, `*Order` sagt, an
  // welcher Stelle er auf der Karte steht.
  const [linkOrder, setLinkOrder] = useState<number[] | null>(null);
  const [serviceOrder, setServiceOrder] = useState<number[] | null>(null);
  const links = useMemo(() => showcase?.links ?? [], [showcase]);
  const services = useMemo(() => servicesPlain(showcase?.services), [showcase]);
  const order = linkOrder && linkOrder.length === links.length ? linkOrder : links.map((_, i) => i);
  const sOrder = serviceOrder && serviceOrder.length === services.length ? serviceOrder : services.map((_, i) => i);
  // Loslassen am Griff löst im Browser auch ein Antippen der Zeile aus; das soll das Häkchen nicht umschalten
  const droppedAt = useRef(0);
  const move = (list: number[], set: (v: number[]) => void) => (from: number, to: number) => {
    droppedAt.current = Date.now();
    if (from === to) return;
    const next = [...list];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    set(next);
  };

  useFocusEffect(
    useCallback(() => {
      let live = true;
      loadShowcase(id, currentUserId)
        .then(async (d) => {
          if (!d?.access.team || !web) return { d, printable: d ? { showcase: d.showcase, qrUrl: null } : null };
          return { d, printable: await printableCard(d.showcase, d.access.founder) };
        })
        .then(
          ({ d, printable }) => {
            if (!live) return;
            setTeam(!!d?.access.team);
            setFounder(!!d?.access.founder);
            setQrUrl(printable?.qrUrl ?? null);
            setShowcase(printable?.showcase ?? null);
          },
          () => live && setShowcase(null),
        );
      return () => {
        live = false;
      };
    }, [id, currentUserId]),
  );

  useEffect(() => {
    if (!showcase || !web || !qrUrl) return;
    let off = false;
    const chosen = linkOn && serviceOn;
    const base = { ...cardData(showcase), qrUrl };
    const data = chosen
      ? { ...base, links: order.filter((i) => linkOn[i]).map((i) => links[i]), serviceLines: sOrder.filter((i) => serviceOn[i]).map((i) => services[i]) }
      : base;
    drawBusinessCard(data).then((s) => {
      if (off || !s) return;
      if (!chosen) {
        // Erste Zeichnung mit allem: vorausgewählt sind die ersten Einträge, so viele wie passen
        setLinkOn(links.map((_, i) => i < s.fit.links));
        setServiceOn(services.map((_, i) => i < s.fit.services));
        return;
      }
      setSides(s);
      setPreview({ front: s.front.toDataURL('image/png'), back: s.back.toDataURL('image/png') });
    });
    return () => {
      off = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `order` und `sOrder` sind aus den Reihenfolgen abgeleitet
  }, [showcase, qrUrl, links, services, linkOn, serviceOn, linkOrder, serviceOrder]);

  // Gewählt, aber nicht (ganz) auf der Karte
  const missingLinks = sides && linkOn ? linkOn.filter(Boolean).length - sides.fit.links : 0;
  const missingServices = sides && serviceOn ? serviceOn.filter(Boolean).length - sides.fit.services : 0;
  // Voll: so viele Häkchen wie Zeilen frei sind; dann lassen sich nur noch Häkchen wegnehmen
  const linksFull = !!sides && !!linkOn && linkOn.filter(Boolean).length >= sides.fit.linkRoom;
  const servicesFull = !!sides && !!serviceOn && serviceOn.filter(Boolean).length >= sides.fit.serviceRoom;
  const toggle = (list: boolean[] | null, set: (v: boolean[]) => void, i: number) =>
    list && Date.now() - droppedAt.current > 400 && set(list.map((v, j) => (j === i ? !v : v)));

  const title = 'Druckbare Visitenkarte';
  if (showcase === undefined) {
    return (
      <SubScreen title={title} navigation="back" onLeadingPress={goBack}>
        <ActivityIndicator color={color.text.secondary} />
      </SubScreen>
    );
  }
  if (showcase === null || !team) {
    return (
      <SubScreen title={title} navigation="back" onLeadingPress={goBack}>
        <Notice message="Die Druckbare Visitenkarte gibt es nur für das Team des Schaufensters." />
      </SubScreen>
    );
  }

  return (
    <SubScreen title={title} navigation="back" onLeadingPress={goBack}>
      <View style={styles.page}>
        <Explanation
          question="Was ist die Druckbare Visitenkarte?"
          answer="Eine Karte aus Papier im Format 85 × 55 mm wie eine Scheckkarte. Vorne stehen Name, Kiez und Deine Services. Hinten stehen der QR-Code zu Deiner Digitalen Visitenkarte, Adresse, Öffnungszeiten, E-Mail und Links. Du kannst die Angaben unter „Inhalte bearbeiten“ ändern."
        />
        {web ? (
          preview ? (
            <View style={styles.sides}>
              <Text style={styles.label}>Vorne</Text>
              <Image source={{ uri: preview.front }} style={styles.card} contentFit="contain" accessibilityLabel={t('Vorderseite der Druckbaren Visitenkarte')} />
              <Text style={styles.label}>Hinten</Text>
              <Image source={{ uri: preview.back }} style={styles.card} contentFit="contain" accessibilityLabel={t('Rückseite der Druckbaren Visitenkarte')} />
            </View>
          ) : (
            <ActivityIndicator color={color.text.secondary} />
          )
        ) : null}
        {web && linkOn && serviceOn && (links.length || services.length) ? (
          <FieldGroup label="Auf der Druckbaren Visitenkarte zeigen">
            {services.length ? (
              <View style={styles.choices}>
                <Text style={styles.label}>{t('Services, vorne')}</Text>
                <SortableList
                  count={sOrder.length}
                  itemKey={(pos) => `s${sOrder[pos]}`}
                  onMove={move(sOrder, setServiceOrder)}
                  renderItem={(pos, handle) => {
                    const i = sOrder[pos];
                    return (
                      <CheckOption
                        label={services[i].replace(/^· /, '')}
                        selected={serviceOn[i]}
                        disabled={servicesFull && !serviceOn[i]}
                        onPress={() => toggle(serviceOn, setServiceOn, i)}
                        trailing={handle}
                      />
                    );
                  }}
                  handleLabel={(pos) => t('Service {n} verschieben', { n: pos + 1 })}
                />
                {servicesFull && serviceOn.some((on) => !on) ? (
                  <QuestionHint
                    question="Warum kann ich nicht mehr Services auswählen?"
                    answer="Die Druckbare Visitenkarte ist nur 85 × 55 mm groß. Vorne unter Deinem Namen ist kein Platz mehr. Um einen anderen Service zu wählen, nimm einen Haken weg. Alle Services stehen auf Deiner Digitalen Visitenkarte."
                  />
                ) : null}
              </View>
            ) : null}
            {links.length ? (
              <View style={styles.choices}>
                <Text style={styles.label}>{t('Links, hinten')}</Text>
                <SortableList
                  count={order.length}
                  itemKey={(pos) => `l${order[pos]}`}
                  onMove={move(order, setLinkOrder)}
                  renderItem={(pos, handle) => {
                    const i = order[pos];
                    return (
                      <CheckOption
                        label={printLink(links[i])}
                        selected={linkOn[i]}
                        disabled={linksFull && !linkOn[i]}
                        onPress={() => toggle(linkOn, setLinkOn, i)}
                        trailing={handle}
                      />
                    );
                  }}
                  handleLabel={(pos) => t('Link {n} verschieben', { n: pos + 1 })}
                />
                {linksFull && linkOn.some((on) => !on) ? (
                  <QuestionHint
                    question="Warum kann ich nicht mehr Links auswählen?"
                    answer="Die Druckbare Visitenkarte ist nur 85 × 55 mm groß. Hinten neben dem QR-Code ist kein Platz mehr. Um einen anderen Link zu wählen, nimm einen Haken weg. Alle Links stehen auf Deiner Digitalen Visitenkarte. Der QR-Code öffnet die Digitale Visitenkarte."
                  />
                ) : null}
              </View>
            ) : null}
            {missingLinks > 0 || missingServices > 0 ? (
              <Notice
                variant="warning"
                message={missingText(missingLinks, missingServices)}
              />
            ) : null}
          </FieldGroup>
        ) : null}
        {web ? (
          <View style={styles.buttons}>
            <Button label="Drucken oder als PDF" disabled={!sides} onPress={() => sides && printCard(sides, showcase.name)} />
            <Button label="Als Bilder herunterladen" variant="secondary" disabled={!sides} onPress={() => sides && downloadCard(sides, showcase.name)} />
            <Notice message={founder ? PRINT_CARD_LINK.founder : PRINT_CARD_LINK.team} />
            <Notice message="Für die Druckerei im Druckdialog „Als PDF sichern“ wählen: Das PDF hat zwei Seiten, vorne und hinten." />
          </View>
        ) : (
          <Button
            label="Im Browser öffnen"
            iconEnd="external"
            onPress={() => Linking.openURL(`${WEB_APP_URL}/schaufenster/${showcase.id}/druck`).catch(() => {})}
          />
        )}
      </View>
    </SubScreen>
  );
}

/** „Nicht alles passt“ mit den Zahlen, die fehlen; Einzahl und Mehrzahl stehen im Text, damit die Übersetzung stimmt */
function missingText(links: number, services: number): string {
  const parts = [
    links === 1 ? t('1 Link') : links > 1 ? t('{count} Links', { count: String(links) }) : '',
    services === 1 ? t('1 Service') : services > 1 ? t('{count} Services', { count: String(services) }) : '',
  ].filter(Boolean);
  return t('Nicht alles passt auf die Karte, es fehlen: {what}. Wähle weniger aus oder kürze die Services.', { what: parts.join(', ') });
}

const styles = themed(() => StyleSheet.create({
  page: { gap: space[24] },
  sides: { gap: space[8] },
  label: { ...text.caption, color: color.text.secondary },
  card: { width: '100%', aspectRatio: CARD_W / CARD_H, borderRadius: radius.md, marginBottom: space[12] },
  buttons: { gap: space[12] },
  choices: { gap: space[8] },
}));

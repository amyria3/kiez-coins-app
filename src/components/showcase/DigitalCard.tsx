import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { contactGroups, placeLine, serviceItems, socialLink, telLink } from '../../data/digitalCard.mjs';
import { shortLink, type Showcase } from '../../data/showcase';
import { t } from '../../data/texts';
import { openLink } from '../../lib/places';
import { themed, font, radius, space, text } from '../../theme/tokens';
import { ShowcaseLogo } from '../ShowcasePlaceholder';
import { katerRingSvg } from '../icons/katerAvatarSvg';
import { Text } from '../T';

// Inhaltspalette der Visitenkarte (wie die Druckbare Visitenkarte und kiezcoins.de/s/…/visitenkarte): Gelbgrün, Tinte
const CARD = '#F0FFA6';
const INK = '#000027';
const INK_SOFT = 'rgba(0, 0, 39, 0.66)';
/**
 * Ab dieser Kartenbreite stehen die Angaben in zwei Spalten (Daria, 2026-12-01). Die Karte ist am Handy unter 400 px
 * breit, in der Web-App 448, am Desktop 572 (Inhaltsbreite 620 der App) und auf der öffentlichen Seite 620. Zwei
 * Spalten greifen also erst am Desktop, wo jede Spalte noch gut 230 px hat.
 */
const COLUMNS_FROM = 560;

/**
 * Die Digitale Visitenkarte in der App (Daria, 2026-11-23): dieselben Angaben wie kiezcoins.de/s/<kurzname>/visitenkarte,
 * vollständig und ohne Höhengrenze. Logo, Name und Ort, alle Services, Adresse, Öffnungszeiten, Kontakt, Webseiten und
 * soziale Netzwerke (antippbar). Das kleine Vorschaubild (visitenkarte.png) bleibt nur für die Linkvorschau in Messengern.
 * Mit `onPress` ist die ganze Karte ein Knopf, z. B. in der Verwaltung zu ihrer eigenen Ansicht.
 */
export function DigitalCard({ showcase: s, onPress }: { showcase: Showcase; onPress?: () => void }) {
  const place = placeLine({ kiez: s.kiez, address: s.address });
  const services = serviceItems(s.services);
  // Kontakt, Webseiten und soziale Netzwerke getrennt wie auf der Schaufenster-Seite (Daria, 2026-11-23)
  const { email, phone, websites, social } = contactGroups(s);
  // Mehr Innenabstand, je breiter die Karte (Daria, 2026-11-28: „Bei dieser Größe kann das Ganze etwas mehr Padding
  // vertragen“). Am Handy (Karte unter 400 px) bleibt es bei 20, in der Web-App (480 px) 32, ab 600 px 48. Die
  // Desktop-Fassung der öffentlichen Karte ist 620 px breit (Daria, 2026-11-28), deshalb greifen die 48 dort schon.
  const [width, setWidth] = useState(0);
  const wide = width >= 600;
  const roomy = wide ? styles.cardWide : width >= 400 ? styles.cardMedium : null;
  const linkRow = (key: string, label: string, links: { href: string; text: string; parts?: [string, string] }[]) =>
    links.length ? (
      <View key={key} style={styles.row}>
        <Text style={styles.label}>{label}</Text>
        {links.map((l) => (
          <Text
            key={l.href}
            noTranslate
            style={l.parts ? styles.linkParts : styles.link}
            accessibilityRole="link"
            onPress={onPress ? undefined : () => openLink(l.href)}
            suppressHighlighting
          >
            {/* Netzwerk und Kennung einzeln unterstrichen: Bricht die Zeile zwischen beiden um, steht am Zeilenende kein
                unterstrichenes Leerzeichen */}
            {l.parts ? (
              <>
                <Text noTranslate style={styles.underline}>{l.parts[0]}</Text> <Text noTranslate style={styles.underline}>{l.parts[1]}</Text>
              </>
            ) : (
              l.text
            )}
          </Text>
        ))}
      </View>
    ) : null;
  // Angaben in zwei Gruppen nach Inhalt: wo und wie man jemanden erreicht (Adresse, Öffnungszeiten, Kontakt) und wo
  // jemand im Netz steht (Webseiten, soziale Netzwerke). Auf breiten Karten stehen die Gruppen nebeneinander statt
  // untereinander (Daria, 2026-12-01: „wenn so viel Platz wieso nicht Grid?“), schmal bleibt alles einspaltig.
  const reachRows = [
    s.address?.trim() ? <Row key="address" label={t('Adresse')} value={s.address.trim()} /> : null,
    s.openingHours?.trim() ? <Row key="hours" label={t('Öffnungszeiten')} value={s.openingHours.trim()} /> : null,
    linkRow('contact', t('Kontakt'), [...(email ? [{ href: `mailto:${email}`, text: email }] : []), ...(phone ? [{ href: telLink(phone), text: phone }] : [])]),
  ].filter(Boolean);
  const onlineRows = [
    linkRow('websites', t(websites.length === 1 ? 'Webseite' : 'Webseiten'), websites.map((l) => ({ href: l, text: shortLink(l) }))),
    linkRow(
      'social',
      t('Soziale Netzwerke'),
      social.map((l) => {
        const n = socialLink(l);
        // Kennungen wie @maria-arkadieff-4994033b0 brechen nicht am Bindestrich um, sondern ganz nach dem Netzwerk:
        // „LinkedIn“, darunter die Kennung. Das unsichtbare Wortverbindungszeichen (U+2060) hält die Teile zusammen.
        if (!n) return { href: l, text: shortLink(l) };
        const handle = n.handle.replace(/-/g, '-\u2060');
        return { href: l, text: `${n.network} ${handle}`, parts: [n.network, handle] as [string, string] };
      }),
    ),
  ].filter(Boolean);
  const reach = reachRows.length ? reachRows : null;
  const online = onlineRows.length ? onlineRows : null;
  // Zwei Spalten nur, wenn beide Gruppen etwas zeigen und die Karte breit genug ist (COLUMNS_FROM)
  const columns = width >= COLUMNS_FROM && !!reach && !!online;
  const card = (
    <View style={[styles.card, roomy]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.head}>
        <ShowcaseLogo image={s.logo} size={64} tone={{ circle: INK, mask: CARD }} />
        <View style={styles.flex}>
          <Text noTranslate style={styles.name}>
            {s.name}
          </Text>
          {place ? (
            <Text noTranslate style={styles.place}>
              {place}
            </Text>
          ) : null}
        </View>
      </View>
      {services.length ? (
        <View style={styles.chips} accessibilityLabel={t('Kompetenzen und Services')}>
          {services.map((x) => (
            <Text key={x} noTranslate style={styles.chip}>
              {x}
            </Text>
          ))}
        </View>
      ) : null}
      {columns ? (
        <View style={[styles.columns, wide && styles.columnsWide]}>
          <View style={[styles.column, wide && styles.columnWide]}>{reach}</View>
          <View style={[styles.column, wide && styles.columnWide]}>{online}</View>
        </View>
      ) : (
        <>
          {reach}
          {online}
        </>
      )}
      {/* Fußzeile rechtsbündig: KiezCoins, Bildmarke mit dickem Ring, Digitale Visitenkarte (Daria, 2026-11-24). Der
          gelbgrüne Kreis der Bildmarke verschwände auf der gelbgrünen Karte, der Ring passt zum Rand der Pillen. */}
      <View style={styles.foot}>
        <Text style={styles.brand}>KiezCoins</Text>
        <SvgXml xml={katerRingSvg()} width={26} height={26} />
        <Text style={styles.kind}>{t('Digitale Visitenkarte')}</Text>
      </View>
    </View>
  );
  if (!onPress) return card;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={t('Digitale Visitenkarte öffnen')} style={({ pressed }) => pressed && styles.pressed}>
      {card}
    </Pressable>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text noTranslate selectable style={styles.value}>
        {value}
      </Text>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  card: { gap: space[16], padding: space[20], borderRadius: radius.md, backgroundColor: CARD },
  cardMedium: { gap: space[20], padding: space[32] },
  cardWide: { gap: space[24], paddingHorizontal: space[48], paddingVertical: space[48] },
  pressed: { opacity: 0.85 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[16] },
  flex: { flex: 1, gap: space[2] },
  name: { ...text.display, color: INK },
  place: { ...text.body, color: INK },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8] },
  chip: {
    ...text.caption,
    color: INK,
    borderWidth: 1.5,
    borderColor: INK,
    borderRadius: radius.full,
    paddingHorizontal: space[12],
    paddingVertical: space[4],
    overflow: 'hidden',
  },
  // Zwei gleich breite Spalten, oben bündig. Spaltenabstand wie der Innenabstand der Karte (32, ab 600 px 48), Abstand
  // der Blöcke in einer Spalte wie auf der Karte (20, ab 600 px 24). So ist jede Spalte bei 572 und 620 px 238 px breit.
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: space[32] },
  columnsWide: { gap: space[48] },
  column: { flex: 1, minWidth: 0, gap: space[20] },
  columnWide: { gap: space[24] },
  row: { gap: space[2] },
  label: { ...text.caption, fontFamily: font.semiBold, color: INK_SOFT },
  value: { ...text.body, color: INK },
  link: { ...text.body, color: INK, textDecorationLine: 'underline' },
  linkParts: { ...text.body, color: INK },
  underline: { textDecorationLine: 'underline' },
  foot: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: space[8], marginTop: space[4] },
  brand: { ...text.bodyStrong, fontFamily: font.onPhoto, color: INK },
  kind: { ...text.caption, color: INK },
}));

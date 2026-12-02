import { useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { contactGroups, placeLine, serviceItems, socialLink, telLink } from '../../data/digitalCard.mjs';
import { shortLink, type Showcase } from '../../data/showcase';
import { cardContact } from '../../data/teamCard.mjs';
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
  // Personenkarte (Daria, 2026-12-01): Mail und Telefon der Person, sonst die des Schaufensters; ihre Links zuerst
  const person = s.person;
  // Kontakt, Webseiten und soziale Netzwerke getrennt wie auf der Schaufenster-Seite (Daria, 2026-11-23)
  const { email, phone, websites, social } = contactGroups(person ? cardContact(s, person) : s);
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
  // Zeilen der rechten Spalte zum Messen: Webseiten, und je Netzwerk die ganze Zeile sowie Netzwerk und Kennung einzeln
  const onlineLines = [
    ...websites.map((l) => ({ full: shortLink(l), parts: null as [string, string] | null })),
    ...social.map((l) => {
      const n = socialLink(l);
      if (!n) return { full: shortLink(l), parts: null };
      const handle = n.handle.replace(/-/g, '-\u2060');
      return { full: `${n.network} ${handle}`, parts: [n.network, handle] as [string, string] };
    }),
  ];
  const reach = reachRows.length ? reachRows : null;
  const online = onlineRows.length ? onlineRows : null;
  // Zwei Spalten nur, wenn beide Gruppen etwas zeigen und die Karte breit genug ist (COLUMNS_FROM)
  const columns = width >= COLUMNS_FROM && !!reach && !!online;
  // Fußzeile rechtsbündig: KiezCoins, Bildmarke mit dickem Ring, Digitale Visitenkarte (Daria, 2026-11-24). Der
  // gelbgrüne Kreis der Bildmarke verschwände auf der gelbgrünen Karte, der Ring passt zum Rand der Pillen. In zwei
  // Spalten steht sie unter den Links der rechten Spalte, rechtsbündig mit dem längsten und nicht breiter als er (Daria,
  // 2026-12-01: „sollte nicht länger sein als der längste Link rechts“), mit mehr Abstand darüber.
  // Sichtbare Breite der rechten Spalte: der längste Link, so wie er umbricht. Eine Zeile, die nicht passt, bricht
  // zwischen Netzwerk und Kennung um; dann zählt der längere der beiden Teile. Der Kasten der Spalte selbst ist breiter.
  const [measured, setMeasured] = useState<Record<string, number>>({});
  const [onlineWidth, setOnlineWidth] = useState(0);
  const measure = (line: string) => (e: LayoutChangeEvent) => {
    const w = Math.ceil(e.nativeEvent.layout.width);
    setMeasured((m) => (m[line] === w ? m : { ...m, [line]: w }));
  };
  const toMeasure = [...new Set(onlineLines.flatMap((l) => [l.full, ...(l.parts ?? [])]))];
  const longest =
    onlineWidth && toMeasure.every((l) => measured[l])
      ? Math.min(
          onlineWidth,
          Math.max(...onlineLines.map((l) => (measured[l.full] <= onlineWidth || !l.parts ? measured[l.full] : Math.max(...l.parts.map((p) => measured[p]))))),
        )
      : 0;
  // Ist die Fußzeile in einer Zeile breiter als der längste Link, stehen KiezCoins und „Digitale Visitenkarte“
  // rechtsbündig übereinander, die Bildmarke rechts daneben (Daria, 2026-12-01)
  const [footNatural, setFootNatural] = useState(0);
  const footReady = !!longest && !!footNatural;
  const stacked = footReady && footNatural > longest;
  const foot = (inColumn: boolean) =>
    inColumn && stacked ? (
      <View style={[styles.footColumn, { width: longest }]}>
        <View style={styles.footStack}>
          <Text style={styles.brand}>KiezCoins</Text>
          <Text style={[styles.kind, styles.kindStacked]}>{t('Digitale Visitenkarte')}</Text>
        </View>
        <SvgXml xml={katerRingSvg()} width={26} height={26} />
      </View>
    ) : (
      <View style={inColumn ? [styles.footColumn, footReady ? { width: longest } : styles.footHidden] : styles.foot}>
        <Text style={styles.brand}>KiezCoins</Text>
        <SvgXml xml={katerRingSvg()} width={26} height={26} />
        <Text style={styles.kind}>{t('Digitale Visitenkarte')}</Text>
      </View>
    );
  const card = (
    <View style={[styles.card, roomy, columns && styles.cardColumns]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.head}>
        <ShowcaseLogo image={person?.photo ?? s.logo} size={64} tone={{ circle: INK, mask: CARD }} />
        {/* Personenkarte: Name und Rolle der Person, darunter das Schaufenster mit Ort */}
        <View style={styles.flex}>
          <Text noTranslate style={styles.name}>
            {person ? person.name : s.name}
          </Text>
          {person?.role ? (
            <Text noTranslate style={styles.place}>
              {person.role}
            </Text>
          ) : null}
          {/* Karte ohne Schaufenster (personShell): Der Rahmen heißt wie die Person, ihr Name stand dann doppelt
              (02.12.2026). Nur ein anderer Name, etwa das Schaufenster der gefundenen Karte, steht hier. */}
          {person && (s.name !== person.name || place) ? (
            <Text noTranslate style={styles.place}>
              {[s.name !== person.name || !s.standalone ? s.name : '', place].filter(Boolean).join(', ')}
            </Text>
          ) : place ? (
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
        <View style={styles.columns}>
          <View style={[styles.column, styles.columnReach]}>{reach}</View>
          <View style={[styles.column, styles.columnOnline]} onLayout={(e) => setOnlineWidth(Math.floor(e.nativeEvent.layout.width))}>
            {online}
            {foot(true)}
          </View>
          {/* Unsichtbar: jede Zeile in ihrer natürlichen Breite, ohne Umbruch */}
          <View style={styles.measure} pointerEvents="none" aria-hidden>
            {toMeasure.map((l) => (
              <Text key={l} noTranslate style={[styles.value, styles.measureLine]} numberOfLines={1} onLayout={measure(l)}>
                {l}
              </Text>
            ))}
            <View style={[styles.foot, styles.measureLine]} onLayout={(e) => setFootNatural(Math.ceil(e.nativeEvent.layout.width))}>
              <Text style={styles.brand}>KiezCoins</Text>
              <SvgXml xml={katerRingSvg()} width={26} height={26} />
              <Text style={styles.kind}>{t('Digitale Visitenkarte')}</Text>
            </View>
          </View>
        </View>
      ) : (
        <>
          {reach}
          {online}
          {foot(false)}
        </>
      )}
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
  // Zwei Spalten (Daria, 2026-12-01: „mehr Space und sauberes Grid-ing“, „Dieser freie Space sollte nicht unendlich
  // breit sein“). Seitlich 48 Innenabstand. Die linke Spalte ist so breit wie ihr längster Eintrag, höchstens 40 %;
  // längere Adressen und Öffnungszeiten brechen dort um. Dann folgt ein fester Abstand von 48 und die rechte Spalte
  // mit dem übrigen Platz, damit Links und Kennungen ganz bleiben.
  cardColumns: { paddingHorizontal: space[48] },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: space[48] },
  column: { minWidth: 0, gap: space[24] },
  columnReach: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', maxWidth: '40%' },
  columnOnline: { flex: 1 },
  measure: { position: 'absolute', left: 0, top: 0, width: 4000, height: 0, overflow: 'hidden', opacity: 0 },
  measureLine: { alignSelf: 'flex-start' },
  row: { gap: space[2] },
  label: { ...text.caption, fontFamily: font.semiBold, color: INK_SOFT },
  value: { ...text.body, color: INK },
  link: { ...text.body, color: INK, textDecorationLine: 'underline' },
  linkParts: { ...text.body, color: INK },
  underline: { textDecorationLine: 'underline' },
  foot: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: space[8], marginTop: space[4] },
  // In der Spalte: 40 Abstand zu den Links (24 + 16), rechtsbündig wie sonst auch. Sie endet, wo der längste Link endet
  // (Daria, 2026-12-01: reicht die Spalte bis zum Innenabstand, hören beide dort auf), und ist nie breiter als er.
  // Bis die Breite gemessen ist, bleibt sie unsichtbar.
  footColumn: { flexDirection: 'row', alignSelf: 'flex-start', justifyContent: 'flex-end', alignItems: 'center', gap: space[8], marginTop: space[16] },
  footStack: { alignItems: 'flex-end' },
  // Gestapelt rückt nur die Zeile „Digitale Visitenkarte“ rechts etwas ein und endet kurz vor KiezCoins (Daria, 2026-12-01)
  // Dazu etwas näher an KiezCoins heran (Daria, 2026-12-01: „etwas weniger gap vertikal“, „etwas mehr margin“)
  kindStacked: { marginRight: space[8], marginTop: -space[2] },
  footHidden: { opacity: 0 },
  brand: { ...text.bodyStrong, fontFamily: font.onPhoto, color: INK },
  kind: { ...text.caption, color: INK },
}));

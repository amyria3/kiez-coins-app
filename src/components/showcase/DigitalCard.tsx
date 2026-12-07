import { BlurView } from 'expo-blur';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { type LayoutChangeEvent, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { contactGroups, placeLine, serviceItems, socialLink, telLink, veil } from '../../data/digitalCard.mjs';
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
/** Seitlicher Innenabstand und fester Abstand der Spalten im zweispaltigen Layout (Daria, 2026-12-01) */
const COLUMN_PAD = space[48];
const COLUMN_GAP = space[48];
/** So lange steht „Kopiert“ statt der Überschrift der Zeile */
const COPIED_MS = 2000;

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
  // Adresse, Mail und Telefon stehen verschwommen da (Daria, 07.12.2026, nach einer kurz öffentlichen Karte: „geblurrd
  // darstellen und nur auf Klick kopieren“). Antippen deckt die Angabe auf und kopiert sie; die Überschrift der Zeile
  // sagt kurz „Kopiert“. Danach verhält sich die Angabe wie vorher: Mail und Telefon öffnen ihre App. Verschwommen
  // steht nur ein Platzhalter (veil), die echte Angabe erst nach dem Antippen.
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState<string | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => (copiedTimer.current ? clearTimeout(copiedTimer.current) : undefined), []);
  const reveal = (row: string, value: string) => {
    setShown((v) => ({ ...v, [value]: true }));
    Clipboard.setStringAsync(value).catch(() => {});
    setCopied(row);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(null), COPIED_MS);
  };
  const display = (value: string) => (shown[value] ? value : veil(value));
  const linkRow = (key: string, label: string, links: { href: string; text: string; parts?: [string, string]; secret?: boolean }[]) =>
    links.length ? (
      <View key={key} style={styles.row}>
        <Text style={styles.label}>{copied === key ? t('Kopiert') : label}</Text>
        {links.map((l) =>
          l.secret && !shown[l.text] ? (
            <Veiled
              key={l.href}
              value={l.text}
              label={label}
              onPress={onPress ? undefined : () => reveal(key, l.text)}
            />
          ) : (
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
          ),
        )}
      </View>
    ) : null;
  // Angaben in zwei Gruppen nach Inhalt: wo und wie man jemanden erreicht (Adresse, Öffnungszeiten, Kontakt) und wo
  // jemand im Netz steht (Webseiten, soziale Netzwerke). Auf breiten Karten stehen die Gruppen nebeneinander statt
  // untereinander (Daria, 2026-12-01: „wenn so viel Platz wieso nicht Grid?“), schmal bleibt alles einspaltig.
  const reachRows = [
    s.address?.trim() ? (
      shown[s.address.trim()] ? (
        <Row key="address" label={copied === 'address' ? t('Kopiert') : t('Adresse')} value={s.address.trim()} />
      ) : (
        <View key="address" style={styles.row}>
          <Text style={styles.label}>{t('Adresse')}</Text>
          <Veiled value={s.address.trim()} label={t('Adresse')} onPress={onPress ? undefined : () => reveal('address', s.address!.trim())} />
        </View>
      )
    ) : null,
    s.openingHours?.trim() ? <Row key="hours" label={t('Öffnungszeiten')} value={s.openingHours.trim()} /> : null,
    linkRow('contact', t('Kontakt'), [
      ...(email ? [{ href: `mailto:${email}`, text: email, secret: true }] : []),
      ...(phone ? [{ href: telLink(phone), text: phone, secret: true }] : []),
    ]),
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
  // Linke Spalte zum Messen (Daria, 2026-12-04: „Layout der Karte funktioniert IN DIESEM Format nicht so gut“, die
  // Mail brach in der Spalte mitten im Wort um). Ganze Zeilen für die natürliche Breite, dazu was nie umbrechen darf:
  // Mail und Telefon als Ganzes, aus Adresse und Öffnungszeiten das längste Wort.
  // Gemessen wird, was dasteht: verdeckt der Platzhalter, damit die echte Angabe auch unsichtbar nicht auf der Seite steht
  const reachText = [display(s.address?.trim() ?? ''), s.openingHours?.trim() ?? ''].filter(Boolean);
  const reachLines = reachText.flatMap((v) => v.split('\n').map((l) => l.trim()).filter(Boolean));
  const reachWords = reachLines.flatMap((l) => l.split(/\s+/));
  const reachSolid = [email, phone].filter(Boolean).map((v) => display(v as string));
  const reach = reachRows.length ? reachRows : null;
  const online = onlineRows.length ? onlineRows : null;
  const [measured, setMeasured] = useState<Record<string, number>>({});
  const measure = (line: string) => (e: LayoutChangeEvent) => {
    const w = Math.ceil(e.nativeEvent.layout.width);
    setMeasured((m) => (m[line] === w ? m : { ...m, [line]: w }));
  };
  const widest = (lines: string[]) => Math.max(0, ...lines.map((l) => measured[l] ?? 0));
  const toMeasure = [...new Set([...onlineLines.flatMap((l) => [l.full, ...(l.parts ?? [])]), ...reachLines, ...reachWords, ...reachSolid])];
  const allMeasured = toMeasure.every((l) => measured[l]);
  // Zwei Spalten kommen in Frage, wenn beide Gruppen etwas zeigen und die Karte breit genug ist (COLUMNS_FROM)
  const candidate = width >= COLUMNS_FROM && !!reach && !!online;
  // Breite der linken Spalte: so breit wie ihr längster Eintrag, höchstens 40 % (Daria, 2026-12-01), aber nie schmaler
  // als das, was nicht umbrechen darf. Die rechte Spalte bekommt den Rest hinter dem festen Abstand von 48.
  const inner = width - 2 * COLUMN_PAD;
  const leftMin = widest([...reachSolid, ...reachWords]);
  const leftWidth = Math.max(leftMin, Math.min(widest([...reachLines, ...reachSolid]), Math.floor(inner * 0.4)));
  const rightWidth = inner - leftWidth - COLUMN_GAP;
  // Was rechts nie umbricht: Webseiten, Netzwerk und Kennung je für sich (dazwischen darf die Zeile umbrechen)
  const rightMin = widest(onlineLines.flatMap((l) => l.parts ?? [l.full]));
  // Zwei Spalten nur, wenn beide Spalten ihre längsten Wörter ganz zeigen; sonst einspaltig wie am Handy. Bis gemessen
  // ist, gilt zweispaltig, weil fast jede Karte so passt.
  const columns = candidate && (!allMeasured || rightWidth >= rightMin);
  // Fußzeile: KiezCoins, Bildmarke mit dickem Ring, Digitale Visitenkarte (Daria, 2026-11-24). Der gelbgrüne Kreis der
  // Bildmarke verschwände auf der gelbgrünen Karte, der Ring passt zum Rand der Pillen. Sie steht immer ganz unten auf
  // der Karte, auch zweispaltig unter beiden Spalten (Daria, 2026-12-04; vorher stand sie unter den Links und rutschte
  // bei wenig Inhalt rechts in die Mitte der Karte).
  // Zweispaltig steht sie in der Bahn der rechten Spalte, rechtsbündig mit dem längsten Link und nicht breiter als er
  // (Daria, 2026-12-01: „sollte nicht länger sein als der längste Link rechts“), in einer Zeile oder KiezCoins und
  // „Digitale Visitenkarte“ übereinander. Ist auch das breiter als der längste Link (etwa nur „auentee.de“), endet sie
  // wie einspaltig am Innenabstand der Karte: Eine Fußzeile, die irgendwo zwischen Link und Rand aufhört, läse sich
  // als Fehler.
  // Sichtbare Breite der rechten Spalte: der längste Link, so wie er umbricht. Eine Zeile, die nicht passt, bricht
  // zwischen Netzwerk und Kennung um; dann zählt der längere der beiden Teile.
  const longest =
    allMeasured && rightWidth > 0
      ? Math.min(
          rightWidth,
          Math.max(...onlineLines.map((l) => (measured[l.full] <= rightWidth || !l.parts ? measured[l.full] : Math.max(...l.parts.map((p) => measured[p]))))),
        )
      : 0;
  const [footNatural, setFootNatural] = useState(0);
  const [footStackNatural, setFootStackNatural] = useState(0);
  const footReady = !!longest && !!footNatural && !!footStackNatural;
  const underLink = footReady && footStackNatural <= longest;
  const footWidth = underLink ? longest : rightWidth;
  const stacked = footReady && footNatural > footWidth;
  const footLine = (
    <>
      <Text style={styles.brand}>KiezCoins</Text>
      <SvgXml xml={katerRingSvg()} width={26} height={26} />
      <Text style={styles.kind}>{t('Digitale Visitenkarte')}</Text>
    </>
  );
  const footStack = (
    <>
      <View style={styles.footStack}>
        <Text style={styles.brand}>KiezCoins</Text>
        <Text style={[styles.kind, styles.kindStacked]}>{t('Digitale Visitenkarte')}</Text>
      </View>
      <SvgXml xml={katerRingSvg()} width={26} height={26} />
    </>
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
        <>
          <View style={styles.columns}>
            <View style={[styles.column, { width: allMeasured ? leftWidth : undefined }, !allMeasured && styles.columnReachUnmeasured]}>{reach}</View>
            <View style={[styles.column, styles.columnOnline]}>{online}</View>
          </View>
          {/* In der Bahn der rechten Spalte; bis die Breite gemessen ist, unsichtbar */}
          <View style={[styles.footColumn, footReady ? { marginLeft: leftWidth + COLUMN_GAP, width: footWidth } : styles.footHidden]}>
            {stacked ? footStack : footLine}
          </View>
        </>
      ) : (
        <>
          {reach}
          {online}
          <View style={styles.foot}>{footLine}</View>
        </>
      )}
      {/* Unsichtbar: jede Zeile in ihrer natürlichen Breite, ohne Umbruch, und die Fußzeile in beiden Fassungen */}
      {candidate ? (
        <View style={styles.measure} pointerEvents="none" aria-hidden>
          {toMeasure.map((l) => (
            <Text key={l} noTranslate style={[styles.value, styles.measureLine]} numberOfLines={1} onLayout={measure(l)}>
              {l}
            </Text>
          ))}
          <View style={[styles.foot, styles.measureLine]} onLayout={(e) => setFootNatural(Math.ceil(e.nativeEvent.layout.width))}>
            {footLine}
          </View>
          <View style={[styles.footColumn, styles.measureLine]} onLayout={(e) => setFootStackNatural(Math.ceil(e.nativeEvent.layout.width))}>
            {footStack}
          </View>
        </View>
      ) : null}
    </View>
  );
  if (!onPress) return card;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={t('Digitale Visitenkarte öffnen')} style={({ pressed }) => pressed && styles.pressed}>
      {card}
    </Pressable>
  );
}

/**
 * Verdeckte Angabe (Daria, 07.12.2026): verschwommener Platzhalter in Tinte, antippbar. Im Web und unter Android
 * zeichnet der Filter die Unschärfe, auf dem iPhone ein Weichzeichner darüber, weil iOS Text nicht filtert.
 */
function Veiled({ value, label, onPress }: { value: string; label: string; onPress?: () => void }) {
  const placeholder = (
    <Text noTranslate style={[styles.value, styles.veiled]} aria-hidden>
      {veil(value)}
    </Text>
  );
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={t('{label} verdeckt. Tippen zeigt und kopiert sie.', { label })}
      style={styles.veil}
      hitSlop={space[8]}
    >
      {placeholder}
      {Platform.OS === 'ios' ? <BlurView intensity={14} tint="light" style={StyleSheet.absoluteFill} /> : null}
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
  // breit sein“). Seitlich 48 Innenabstand, dann die linke Spalte in gemessener Breite (leftWidth), ein fester Abstand
  // von 48 und die rechte Spalte mit dem übrigen Platz, damit Links und Kennungen ganz bleiben.
  cardColumns: { paddingHorizontal: COLUMN_PAD },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: COLUMN_GAP },
  column: { minWidth: 0, gap: space[24] },
  // Bis gemessen ist: so breit wie der Inhalt, höchstens 40 %
  columnReachUnmeasured: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', maxWidth: '40%' },
  columnOnline: { flex: 1 },
  measure: { position: 'absolute', left: 0, top: 0, width: 4000, height: 0, overflow: 'hidden', opacity: 0 },
  measureLine: { alignSelf: 'flex-start' },
  row: { gap: space[2] },
  label: { ...text.caption, fontFamily: font.semiBold, color: INK_SOFT },
  value: { ...text.body, color: INK },
  // Verschwommen, aber als Tinte erkennbar: Platz und Form der Angabe bleiben (Daria, 07.12.2026)
  // Die Unschärfe läuft frei aus; nur auf dem iPhone begrenzt die Fläche den Weichzeichner
  veil: { alignSelf: 'flex-start', ...(Platform.OS === 'ios' ? { overflow: 'hidden' as const, borderRadius: radius.sm } : null) },
  veiled: Platform.select({
    web: { filter: 'blur(5px)', userSelect: 'none', cursor: 'pointer' } as object,
    android: { filter: [{ blur: 5 }] } as object,
    default: {},
  }),
  link: { ...text.body, color: INK, textDecorationLine: 'underline' },
  linkParts: { ...text.body, color: INK },
  underline: { textDecorationLine: 'underline' },
  foot: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: space[8], marginTop: space[4] },
  // Zweispaltig: 40 Abstand zur längeren Spalte (24 + 16), rechtsbündig in ihrer Bahn (Breite und Einzug gemessen).
  footColumn: { flexDirection: 'row', alignSelf: 'flex-start', justifyContent: 'flex-end', alignItems: 'center', gap: space[8], marginTop: space[16] },
  footStack: { alignItems: 'flex-end' },
  // Gestapelt rückt nur die Zeile „Digitale Visitenkarte“ rechts etwas ein und endet kurz vor KiezCoins (Daria, 2026-12-01)
  // Dazu etwas näher an KiezCoins heran (Daria, 2026-12-01: „etwas weniger gap vertikal“, „etwas mehr margin“)
  kindStacked: { marginRight: space[8], marginTop: -space[2] },
  footHidden: { opacity: 0 },
  brand: { ...text.bodyStrong, fontFamily: font.onPhoto, color: INK },
  kind: { ...text.caption, color: INK },
}));

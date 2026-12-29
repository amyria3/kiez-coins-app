import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type TextInputKeyPressEventData,
} from 'react-native';
import { ScrollView } from '@kiezcoins/ui/components/Scroll';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import {
  SHEET_FONTS,
  SHEET_SIZE_MAX,
  SHEET_SIZE_MIN,
  formatSheetStyle,
  parseSheetStyle,
  sheetFont,
  useSheetFonts,
  type SheetAlign,
} from '../data/sheetFonts';
import { themed, color, font, space, text, typeScale } from '@kiezcoins/ui/theme/tokens';
import { SHEET_EDITOR_MAX_WIDTH } from '@kiezcoins/ui/theme/layout';
import { MAX_SHEETS, PAGES_PER_POST, endsPart, firstSentence, partOf, sentenceCut, splitParts } from '../data/textParts';
import { Text } from '@kiezcoins/ui/components/T';
import { t } from '@kiezcoins/sprache/texts';
import { openLink } from '@kiezcoins/ui/lib/places';
import type { TextSeries, User } from '../data/types';
import { activeMention, insertMention, mentionSuggestions } from '../lib/mentions';
import { MentionSuggestions, MentionText, useMentionCandidates } from './Mentions';
import { Notice } from '@kiezcoins/ui/components/Content';
import { Chip } from '@kiezcoins/ui/components/Form';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { StickerOverlay } from './sticker/StickerLayer';
import type { PlacedSticker } from '../data/stickerPlacement';

/**
 * Posts nur mit Text (Daria, 07.11.2026): Text auf Blättern in unserem gelblichen Weiß, im Format 4:5 wie
 * Instagram-Slides. Wird ein Blatt voll, geht es auf dem nächsten weiter, höchstens 10 Blätter.
 * Schrift und Ränder wachsen mit der Breite des Blatts, damit jedes Blatt überall gleich umbricht.
 */
export const MAX_PAGES = PAGES_PER_POST;
/** Höhe zu Breite */
export const SHEET_RATIO = 5 / 4;
// Farben des Blatts: `color.sheet` in tokens.ts (Papier, Tinte, gedämpfte Schrift, Links)

export function sheetMetrics(width: number, fontKey?: string) {
  // fontKey: Schrift, dazu wahlweise Größe und Ausrichtung (data/sheetFonts.ts)
  const style = parseSheetStyle(fontKey);
  const f = sheetFont(style.font);
  const pad = Math.round(width * 0.11);
  // Oben und unten deutlich mehr Luft als an den Seiten (Daria, 07.11.2026)
  const padY = Math.round(width * 0.19);
  // 15 % kleiner (Daria, 07.11.2026)
  const fontSize = width * 0.0544 * f.scale * style.size;
  const lineHeight = Math.round(fontSize * f.leading);
  const titleSize = width * 0.0714 * f.scale * style.size;
  const titleLineHeight = Math.round(titleSize * Math.max(1.18, f.leading - 0.2));
  return {
    pad,
    padY,
    innerWidth: width - 2 * pad,
    innerHeight: Math.round(width * SHEET_RATIO) - 2 * padY,
    body: { fontFamily: f.body, fontSize, lineHeight, color: color.sheet.ink, textAlign: style.align },
    title: {
      fontFamily: f.title,
      fontSize: titleSize,
      lineHeight: titleLineHeight,
      color: color.sheet.ink,
      letterSpacing: f.key === 'inter' ? -0.3 : 0,
      textAlign: style.align,
    },
    /** Abstand zwischen Titel und Text */
    titleGap: Math.round(lineHeight * 0.5),
    lineHeight,
  };
}

/** Post nur mit Text: Blätter statt Foto */
export const isTextPost = (c: { pages?: string[] }) => !!c.pages?.length;

/** Ganzer Text eines Text-Posts, z. B. für Vorlesen und Übersetzen */
export const pagesText = (pages: string[]) => pages.join(' ').replace(/\s+/g, ' ').trim();

// Links mit http(s) oder www, @Namen wie in den Kommentaren
export const RICH = /(https?:\/\/[^\s]+|www\.[^\s]+|@[\p{L}\p{N}_]+)/u;
const TRAILING = /[.,!?;:)\]»“"']+$/;

// Nur Links; @Namen erkennt `MentionText` wie in Kommentaren, auch mit Leerzeichen
const LINKS = /(https?:\/\/[^\s]+|www\.[^\s]+)/u;

/** Text eines Blatts: Links öffnen sich, @Namen führen zum Profil, wenn es die Person gibt. */
export function RichSheetText({ value, linkStyle }: { value: string; linkStyle?: object }) {
  const renderLinks = (plain: string, key: number) => (
    <Fragment key={key}>
      {plain.split(LINKS).map((part, i) => {
        if (i % 2 === 0) return part;
        const rest = part.match(TRAILING)?.[0] ?? '';
        const link = rest ? part.slice(0, -rest.length) : part;
        return (
          <Text key={i} noTranslate>
            <Text noTranslate style={[styles.link, linkStyle]} accessibilityRole="link" onPress={() => openLink(link)}>
              {link}
            </Text>
            {rest}
          </Text>
        );
      })}
    </Fragment>
  );
  return <MentionText value={value} linkStyle={[styles.mention, linkStyle]} renderPlain={renderLinks} />;
}

/** Ein Blatt zum Ansehen. Der Titel steht nur auf dem ersten. */
export function Sheet({
  text,
  title,
  width,
  index,
  count,
  fontKey,
  paper,
  part,
  stickers,
}: {
  text: string;
  title?: string;
  width: number;
  index: number;
  count: number;
  fontKey?: string;
  /** Teil eines Textes über mehrere Posts */
  part?: SheetPart;
  /** Andere Papierfarbe als `PAPER`, z. B. die Fläche der Post-Karte im Feed */
  paper?: string;
  /** Eigene Sticker, nur auf dem ersten Blatt wie auf dem ersten Foto (Daria, 12.12.2026) */
  stickers?: PlacedSticker[];
}) {
  useSheetFonts();
  const m = sheetMetrics(width, fontKey);
  return (
    <View style={[styles.sheet, paper ? { backgroundColor: paper } : null, { width, height: Math.round(width * SHEET_RATIO), paddingHorizontal: m.pad, paddingVertical: m.padY }]}>
      {index === 0 && title?.trim() ? (
        <Text noTranslate style={[m.title, { marginBottom: m.titleGap }]}>
          {title.trim()}
        </Text>
      ) : null}
      <Text noTranslate style={m.body}>
        <RichSheetText value={text} />
      </Text>
      <SheetMarks width={width} m={m} page={index} count={count} part={part} />
      {stickers?.length ? <StickerOverlay stickers={stickers} /> : null}
    </View>
  );
}

/**
 * Ränder eines Blatts (2026-12-01): unten rechts die Seitenzahl im Post, bei einem Text über mehrere Posts oben links
 * „Teil 2 von 3“ und auf dem letzten Blatt unten links „Weiter in Teil 3“. Beides steht im Rand, wie die Seitenzahl,
 * und nimmt dem Text keinen Platz.
 */
export type SheetPart = { index: number; count: number; onNext?: () => void };

function SheetMarks({ width, m, page, count, part }: { width: number; m: ReturnType<typeof sheetMetrics>; page: number; count: number; part?: SheetPart }) {
  const size = { fontSize: width * 0.03, lineHeight: Math.round(width * 0.03 * 1.4) };
  const edge = Math.round(m.padY * 0.4);
  const last = page === count - 1;
  const next = part && last && part.index < part.count - 1 ? part.index + 2 : 0;
  return (
    <>
      {part ? (
        <Text style={[styles.pageNo, size, { left: m.pad, top: edge }]}>{t('Teil {teil} von {von}', { teil: part.index + 1, von: part.count })}</Text>
      ) : null}
      {next ? (
        <Text
          style={[styles.pageNo, styles.nextPart, size, { left: m.pad, bottom: edge }]}
          onPress={part?.onNext}
          accessibilityRole={part?.onNext ? 'link' : undefined}
          suppressHighlighting
        >
          {t('Weiter in Teil {teil}', { teil: next })}
        </Text>
      ) : null}
      {count > 1 ? <Text style={[styles.pageNo, size, { right: m.pad, bottom: edge }]}>{`${page + 1}/${count}`}</Text> : null}
    </>
  );
}

/** Blätter nebeneinander zum Wischen, mit Punkten darunter */
export function SheetPager({
  pages,
  title,
  width,
  dots = true,
  fontKey,
  paper,
  series,
  stickers,
}: {
  pages: string[];
  title?: string;
  width: number;
  dots?: boolean;
  fontKey?: string;
  /** Papierfarbe aller Blätter, siehe `Sheet` */
  paper?: string;
  /** Teil eines langen Textes: „Teil 2 von 3“, das letzte Blatt führt zum nächsten Teil */
  series?: TextSeries;
  /** Sticker auf dem ersten Blatt */
  stickers?: PlacedSticker[];
}) {
  const [page, setPage] = useState(0);
  const router = useRouter();
  if (!width) return null;
  // Vorschau eines langen Textes vor dem Veröffentlichen: alle Teile hintereinander, Seitenzahl und Titel je Teil
  const parts = !series && pages.length > PAGES_PER_POST ? splitParts(pages) : null;
  const nextId = series?.nextId;
  const partOfSheet = (i: number): SheetPart | undefined =>
    series
      ? { index: series.part - 1, count: series.count, onNext: nextId ? () => router.push(`/challenge/${nextId}`) : undefined }
      : parts
        ? { index: partOf(i).part, count: parts.length }
        : undefined;
  const sheetProps = (i: number) =>
    parts
      ? { index: partOf(i).page, count: parts[partOf(i).part].length, part: partOfSheet(i) }
      : { index: i, count: pages.length, part: partOfSheet(i) };
  if (pages.length === 1) return <Sheet text={pages[0]} title={title} width={width} fontKey={fontKey} paper={paper} stickers={stickers} {...sheetProps(0)} />;
  return (
    <View>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        style={{ width }}
      >
        {pages.map((p, i) => (
          <Sheet key={i} text={p} title={title} width={width} fontKey={fontKey} paper={paper} stickers={i === 0 ? stickers : undefined} {...sheetProps(i)} />
        ))}
      </ScrollView>
      {dots ? (
        // Vorschau eines langen Textes: Punkte je Teil als Gruppe, wie beim Schreiben
        <View style={styles.dots} pointerEvents="none">
          {(parts ?? [pages]).map((part, g) => (
            <View key={g} style={styles.dotGroup}>
              {part.map((_, j) => {
                const i = g * PAGES_PER_POST + j;
                return <View key={i} style={[styles.dot, i === page && styles.dotActive]} />;
              })}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Blätter an der Stelle des Fotos im Detail und in der Vorschau: so groß, wie der Platz zwischen den Knöpfen oben
 * und dem Glasblatt unten erlaubt, mittig.
 */
export function TextHero({
  pages,
  title,
  fontKey,
  bottom = 120,
  series,
  stickers,
}: {
  pages: string[];
  title?: string;
  fontKey?: string;
  bottom?: number;
  series?: TextSeries;
  stickers?: PlacedSticker[];
}) {
  const insets = useSafeAreaInsets();
  const top = insets.top + 64;
  const [size, setSize] = useState({ w: 0, h: 0 });
  const width = Math.floor(Math.max(0, Math.min(size.w - 2 * space[16], (size.h - top - bottom) / SHEET_RATIO)));
  return (
    <View
      style={[StyleSheet.absoluteFill, styles.hero, { paddingTop: top, paddingBottom: bottom }]}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {width > 80 ? <SheetPager pages={pages} title={title} width={width} fontKey={fontKey} series={series} stickers={stickers} /> : null}
    </View>
  );
}

type Selection = { page: number; pos: number };

/** Cursor setzen: in der App über `setSelection`, im Browser über das Textfeld selbst */
function placeCursor(input: TextInput | null, pos: number) {
  if (!input) return;
  const target = input as unknown as {
    setSelection?: (start: number, end: number) => void;
    setSelectionRange?: (start: number, end: number) => void;
    value?: string;
  };
  input.focus();
  if (target.setSelectionRange) {
    // Browser: sofort setzen, sonst landen schnelle Tasten an der falschen Stelle. Kommt der neue Text erst
    // mit dem nächsten Rendern an, noch einmal danach.
    target.setSelectionRange(pos, pos);
    requestAnimationFrame(() => target.setSelectionRange?.(pos, pos));
  } else {
    setTimeout(() => target.setSelection?.(pos, pos), 0);
  }
}

/**
 * Blätter zum Schreiben (Daria, 07.11.2026). Jedes Blatt ist ein Textfeld mit fester Höhe. Unsichtbare Kopien
 * messen, wie hoch der Text wirklich ist. Läuft ein Blatt über, wandert der Rest ab dem letzten ganzen Wort aufs
 * nächste Blatt, und der Cursor geht mit. Wird auf einem Blatt Platz frei, rücken Wörter vom nächsten nach.
 */
export function SheetEditor({
  title,
  onTitleChange,
  pages,
  onPagesChange,
  placeholder = 'Was möchtest Du erzählen?',
  fontKey,
  onFontChange,
  mentions: mentionScope,
  maxSheets = MAX_SHEETS,
  fixedTitle,
  maxLength,
  onSticker,
  stickerLayer,
}: {
  title: string;
  onTitleChange: (title: string) => void;
  pages: string[];
  onPagesChange: (pages: string[]) => void;
  placeholder?: string;
  fontKey?: string;
  /** Neue Schrift, Größe oder Ausrichtung, zusammen als ein Wert (data/sheetFonts.ts) */
  onFontChange?: (font: string) => void;
  /** Wen die Blätter mit @ vorschlagen, wie bei `TagTextField`; `false` keine */
  mentions?: { groupId?: string } | false;
  /** Höchstens so viele Blätter. Ein veröffentlichter Post bleibt ein Post: `PAGES_PER_POST` */
  maxSheets?: number;
  /** Fester Titel statt des Felds, z. B. „Rätsel“ über der Frage, wie später im Feed; leer: kein Titel */
  fixedTitle?: string;
  /** Höchstens so viele Zeichen auf allen Blättern zusammen, z. B. die Frage eines Rätsels */
  maxLength?: number;
  /** Knopf „Sticker aufkleben“ neben der Ausrichtung (useStickerTool) */
  onSticker?: () => void;
  /** Sticker zum Bearbeiten (useStickerTool `layer`), über dem ersten Blatt */
  stickerLayer?: ReactNode;
}) {
  const fontsReady = useSheetFonts();
  const candidates = useMentionCandidates(mentionScope === false ? { off: true } : mentionScope);
  // Cursor für die @-Vorschläge; `focus` oben ist ein Ref und löst kein neues Rendern aus
  const [caret, setCaret] = useState<Selection | null>(null);
  const style = parseSheetStyle(fontKey);
  const [width, setWidth] = useState(0);
  const m = sheetMetrics(width || 320, fontKey);
  const inputs = useRef<(TextInput | null)[]>([]);
  // Gemessene Höhe je Blatt, zusammen mit dem Text, für den sie gilt
  const [heights, setHeights] = useState<Record<number, { text: string; h: number }>>({});
  const [titleHeight, setTitleHeight] = useState(0);
  const focus = useRef<Selection | null>(null);
  // Blätter, die gerade übergelaufen sind: Dort rücken keine Wörter nach, bis jemand dort tippt
  const noPull = useRef(new Set<number>());
  // Nach einem Blattwechsel: Tasten, die noch im alten Blatt landen, gehen ans neue
  const redirect = useRef<{ from: number; keep: string; to: number; pos: number } | null>(null);
  const [full, setFull] = useState(false);
  const list = pages.length ? pages : [''];
  // Blätter liegen nebeneinander zum Wischen (Daria, 07.11.2026). `current` ist das Blatt mit dem Cursor,
  // `shown` das Blatt, das gerade zu sehen ist.
  const pager = useRef<ScrollView>(null);
  const [current, setCurrent] = useState(0);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (width && current < list.length) pager.current?.scrollTo({ x: current * width, animated: true });
  }, [current, width, list.length]);

  // Über 10 Blätter hinaus geht der Text als nächster Post weiter (data/textParts.ts, 2026-12-01)
  const update = (next: string[]) => onPagesChange(next.slice(0, maxSheets));
  const parts = splitParts(list);

  // Andere Schrift oder Größe: Wörter dürfen wieder nachrücken. Die Höhen nicht löschen: Bleibt eine Höhe gleich,
  // meldet die Messung sie nicht neu, und die Blätter blieben ungeprüft.
  useEffect(() => {
    noPull.current.clear();
  }, [fontKey, fontsReady]);

  useEffect(() => {
    if (!width || !fontsReady) return;
    for (let k = 0; k < list.length; k++) {
      const measured = heights[k];
      if (!measured || measured.text !== list[k]) return;
      // Der Titel steht auf dem ersten Blatt jedes Posts, auch bei Teil 2 und weiter
      const avail = partOf(k).page === 0 ? m.innerHeight - (title.trim() ? titleHeight + m.titleGap : 0) : m.innerHeight;
      const text = list[k];
      if (measured.h > avail + 1 && text.length > 1) {
        // Schätzen, wie viel passt, und ab dem letzten Leerzeichen davor abschneiden
        const target = Math.max(1, Math.floor((text.length * avail) / measured.h));
        let cut = -1;
        for (let i = Math.min(target, text.length - 1); i > 0; i--) {
          if (/\s/.test(text[i])) {
            cut = i;
            break;
          }
        }
        // Letztes Blatt eines Posts: Der Post endet am Ende eines Satzes oder Absatzes, der Rest beginnt den nächsten
        const sentence = endsPart(k) && k < maxSheets - 1 ? sentenceCut(text, target) : -1;
        const keep = sentence > 0 ? text.slice(0, sentence) : cut > 0 ? text.slice(0, cut) : text.slice(0, target);
        // Wo der Rest im alten Text beginnt
        const from = sentence > 0 ? sentence + (text.slice(sentence).match(/^\s*/)?.[0].length ?? 0) : cut > 0 ? cut + 1 : target;
        const tail = text.slice(from);
        const next = [...list];
        next[k] = keep;
        noPull.current.add(k);
        if (k === maxSheets - 1) {
          setFull(true);
          update(next);
          return;
        }
        const following = list[k + 1];
        next[k + 1] = following === undefined ? tail : following ? `${tail} ${following}` : tail;
        update(next);
        // Wer am Ende tippt, schreibt auf dem neuen Blatt weiter
        const f = focus.current;
        if (f && f.page === k && f.pos > keep.length) {
          const atEnd = f.pos >= text.length - 1;
          const pos = atEnd ? tail.length : Math.max(0, Math.min(tail.length, f.pos - from));
          focus.current = { page: k + 1, pos };
          setCurrent(k + 1);
          // Was noch auf diesem Blatt ankommt, bevor der Cursor drüben ist, gehört aufs nächste Blatt
          redirect.current = { from: k, keep, to: k + 1, pos };
          placeCursor(inputs.current[k + 1], pos);
        }
        return;
      }
      const following = list[k + 1];
      if (following === undefined || noPull.current.has(k) || focus.current?.page === k + 1) continue;
      // Leeres letztes Blatt ohne Cursor fällt weg
      if (!following && k + 1 === list.length - 1) {
        update(list.slice(0, -1));
        return;
      }
      if (measured.h + m.lineHeight <= avail) {
        // Am Ende eines Posts rückt nur ein ganzer Satz nach. Passt er nicht, schiebt das Überlaufen ihn zurück.
        const whole = endsPart(k) && k < maxSheets - 1 ? firstSentence(following) : 0;
        if (whole < 0) continue;
        const word = whole ? following.slice(0, whole) : following.match(/^\s*\S+/)?.[0];
        if (!word) continue;
        const sep = /\n/.test(word.match(/^\s*/)?.[0] ?? '') ? '\n' : ' ';
        const next = [...list];
        next[k] = text ? `${text}${sep}${word.trim()}` : word.trim();
        next[k + 1] = following.slice(word.length).replace(/^ /, '');
        update(next);
        return;
      }
    }
    // Jede neue Messung oder Eingabe prüft die Blätter neu
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, pages, heights, titleHeight, title, fontKey, fontsReady]);

  const onChange = (k: number, value: string) => {
    const rd = redirect.current;
    if (rd && rd.from === k && value.length > rd.keep.length && value.startsWith(rd.keep)) {
      const extra = value.slice(rd.keep.length);
      const next = [...list];
      next[k] = rd.keep;
      const target = next[rd.to] ?? '';
      next[rd.to] = target.slice(0, rd.pos) + extra + target.slice(rd.pos);
      rd.pos += extra.length;
      focus.current = { page: rd.to, pos: rd.pos };
      update(next);
      placeCursor(inputs.current[rd.to], rd.pos);
      return;
    }
    redirect.current = null;
    noPull.current.delete(k);
    if (k > 0) noPull.current.delete(k - 1);
    setFull(false);
    const next = [...list];
    next[k] = value;
    update(next);
  };

  // @-Erwähnung am Cursor: Vorschläge unter den Blättern (Daria, 2026-11-29)
  const mention = caret && candidates.length ? activeMention(list[caret.page] ?? '', caret.pos) : null;
  const found = mention ? mentionSuggestions(candidates, mention.query) : [];
  const suggestions = found.length === 1 && found[0].name.toLocaleLowerCase() === mention?.query.toLocaleLowerCase() ? [] : found;
  const pickMention = (user: User) => {
    if (!caret || !mention) return;
    const k = caret.page;
    const next = insertMention(list[k] ?? '', mention.start, caret.pos, user.name);
    const pages = [...list];
    pages[k] = next.text;
    noPull.current.delete(k);
    update(pages);
    focus.current = { page: k, pos: next.cursor };
    setCaret({ page: k, pos: next.cursor });
    placeCursor(inputs.current[k], next.cursor);
  };

  const onKeyPress = (k: number) => (e: NativeSyntheticEvent<TextInputKeyPressEventData>) => {
    if (e.nativeEvent.key !== 'Backspace' || k === 0) return;
    const f = focus.current;
    if (list[k] === '') {
      // Leeres Blatt weg, weiter am Ende des Blatts davor
      const next = list.filter((_, i) => i !== k);
      update(next);
      focus.current = { page: k - 1, pos: next[k - 1].length };
      setCurrent(k - 1);
      placeCursor(inputs.current[k - 1], next[k - 1].length);
    } else if (f && f.page === k && f.pos === 0) {
      // Am Anfang eines Blatts löscht Zurück das letzte Zeichen des Blatts davor
      const next = [...list];
      next[k - 1] = next[k - 1].slice(0, -1);
      noPull.current.delete(k - 1);
      update(next);
    }
  };

  return (
    <View onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))} style={styles.editor}>
      {onFontChange ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fonts}>
          {SHEET_FONTS.map((f) => (
            <Chip
              key={f.key}
              variant="sheet"
              label={f.label}
              noTranslate
              selected={style.font === f.key}
              onPress={() => onFontChange(formatSheetStyle({ ...style, font: f.key }))}
              accessibilityLabel={`Schrift ${f.label}`}
              labelStyle={{ fontFamily: f.body }}
            />
          ))}
        </ScrollView>
      ) : null}
      {onFontChange ? (
        <View style={styles.tools}>
          <AlignChoice value={style.align} onChange={(align) => onFontChange(formatSheetStyle({ ...style, align }))} />
          <SizeSlider value={style.size} onChange={(size) => onFontChange(formatSheetStyle({ ...style, size }))} />
          {onSticker ? (
            // Wie beim Foto: Sticker kleben auf dem ersten Blatt, Ziehen und Griff wie dort (Daria, 12.12.2026)
            <Chip variant="sheet" label="Sticker aufkleben" onPress={onSticker} style={styles.stickerButton}>
              <Icon name="sticker" size={18} color={color.text.primary} />
            </Chip>
          ) : null}
        </View>
      ) : null}
      {width ? (
        <ScrollView
          ref={pager}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={32}
          onScroll={(e) => setShown(Math.round(e.nativeEvent.contentOffset.x / width))}
          style={{ width }}
        >
          {list.map((value, k) => {
            const firstAvail = m.innerHeight - ((fixedTitle ?? title).trim() ? titleHeight + m.titleGap : 0);
            return (
              <View key={k} style={[styles.sheet, { width, height: Math.round(width * SHEET_RATIO), paddingHorizontal: m.pad, paddingVertical: m.padY }]}>
                {k === 0 && fixedTitle !== undefined ? (
                  fixedTitle ? (
                    <Text noTranslate style={[m.title, { marginBottom: m.titleGap }]} onLayout={(e) => setTitleHeight(Math.ceil(e.nativeEvent.layout.height))}>
                      {fixedTitle}
                    </Text>
                  ) : null
                ) : k === 0 ? (
                  <>
                    <TextInput
                      value={title}
                      onChangeText={onTitleChange}
                      placeholder={t('Titel (freiwillig)')}
                      placeholderTextColor={color.sheet.inkMuted}
                      maxLength={60}
                      multiline
                      scrollEnabled={false}
                      submitBehavior="blurAndSubmit"
                      style={[m.title, styles.input, { height: (titleHeight || m.title.lineHeight) + 4, marginBottom: m.titleGap - 4 }]}
                      accessibilityLabel={t('Titel')}
                    />
                    <Text
                      // Neu einhängen bei jeder Änderung: onLayout meldet sonst nur, wenn sich die Höhe ändert
                      key={`${fontKey}|${title}`}
                      noTranslate
                      style={[m.title, styles.measure, { width: m.innerWidth }]}
                      onLayout={(e) => setTitleHeight(Math.ceil(e.nativeEvent.layout.height))}
                    >
                      {`${title}​`}
                    </Text>
                  </>
                ) : partOf(k).page === 0 && title.trim() ? (
                  // Teil 2 und weiter: Der Titel steht dort wie später im Feed, schreiben lässt er sich nur auf Blatt 1
                  <Text noTranslate style={[m.title, { height: titleHeight || m.title.lineHeight, marginBottom: m.titleGap }]}>
                    {title.trim()}
                  </Text>
                ) : null}
                <TextInput
                  ref={(r) => {
                    inputs.current[k] = r;
                  }}
                  value={value}
                  onChangeText={(v) => onChange(k, v)}
                  onKeyPress={onKeyPress(k)}
                  onFocus={() => {
                    setCurrent(k);
                    if (redirect.current?.to === k) redirect.current = null;
                    if (focus.current?.page !== k) focus.current = { page: k, pos: value.length };
                    setCaret(focus.current);
                  }}
                  onSelectionChange={(e) => {
                    focus.current = { page: k, pos: e.nativeEvent.selection.end };
                    setCaret({ page: k, pos: e.nativeEvent.selection.end });
                  }}
                  onBlur={() => {
                    if (focus.current?.page === k) focus.current = null;
                    // Später, damit ein Tipp auf einen Vorschlag noch ankommt
                    setTimeout(() => setCaret((c) => (c?.page === k && focus.current?.page !== k ? null : c)), 200);
                  }}
                  placeholder={k === 0 ? t(placeholder) : undefined}
                  placeholderTextColor={color.sheet.inkMuted}
                  multiline
                  scrollEnabled={false}
                  textAlignVertical="top"
                  maxLength={maxSheets === 1 ? maxLength : undefined}
                  style={[m.body, styles.input, { height: partOf(k).page === 0 ? firstAvail : m.innerHeight }]}
                  accessibilityLabel={`Blatt ${k + 1}`}
                />
                <Text
                  key={`${fontKey}|${value}`}
                  noTranslate
                  style={[m.body, styles.measure, { width: m.innerWidth }]}
                  onLayout={(e) => {
                    const h = Math.ceil(e.nativeEvent.layout.height);
                    setHeights((all) => (all[k]?.text === value && all[k]?.h === h ? all : { ...all, [k]: { text: value, h } }));
                  }}
                >
                  {`${value}​`}
                </Text>
                <SheetMarks
                  width={width}
                  m={m}
                  page={partOf(k).page}
                  count={parts[partOf(k).part].length}
                  part={parts.length > 1 ? { index: partOf(k).part, count: parts.length } : undefined}
                />
                {k === 0 ? stickerLayer : null}
              </View>
            );
          })}
        </ScrollView>
      ) : null}
      <MentionSuggestions suggestions={suggestions} onPick={pickMention} />
      {width && list.length > 1 ? (
        // Punkte je Post als Gruppe, mit Abstand zwischen den Posts
        <View style={styles.dots}>
          {parts.map((part, p) => (
            <View key={p} style={styles.dotGroup}>
              {part.map((_, j) => {
                const i = p * PAGES_PER_POST + j;
                return (
                  <Pressable
                    key={i}
                    onPress={() => pager.current?.scrollTo({ x: i * width, animated: true })}
                    accessibilityRole="button"
                    accessibilityLabel={parts.length > 1 ? t('Zu Teil {teil}, Blatt {blatt}', { teil: p + 1, blatt: j + 1 }) : `Zu Blatt ${i + 1}`}
                    hitSlop={8}
                  >
                    <View style={[styles.dot, i === shown && styles.dotActive]} />
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      ) : null}
      {parts.length > 1 && !full ? (
        <Notice message={t('Dein Text wird auf {n} Posts verteilt. Sie erscheinen nacheinander, jeder zeigt auf den nächsten.', { n: parts.length })} />
      ) : null}
      {full ? (
        <Text style={styles.full}>
          {maxSheets === 1
            ? 'Mehr passt nicht auf das Blatt.'
            : maxSheets > PAGES_PER_POST
            ? t('Ein Text hat höchstens {n} Posts. Der restliche Text passt nicht mehr hinein.', { n: Math.ceil(maxSheets / PAGES_PER_POST) })
            : 'Ein Text hat höchstens 10 Blätter. Der restliche Text passt nicht mehr hinein.'}
        </Text>
      ) : null}
    </View>
  );
}

/** Links oder mittig: zwei Knöpfe mit gezeichneten Zeilen */
function AlignChoice({ value, onChange }: { value: SheetAlign; onChange: (align: SheetAlign) => void }) {
  return (
    <View style={styles.alignRow} accessibilityRole="radiogroup">
      {(['left', 'center'] as const).map((a) => {
        const selected = value === a;
        return (
          <Chip
            key={a}
            variant="sheet"
            label={a === 'left' ? 'Linksbündig' : 'Zentriert'}
            selected={selected}
            onPress={() => onChange(a)}
            style={styles.alignButton}
          >
            {[16, 11, 16, 9].map((w, i) => (
              <View
                key={i}
                style={[
                  styles.alignLine,
                  { width: w, alignSelf: a === 'left' ? 'flex-start' : 'center' },
                  { backgroundColor: selected ? color.sheet.ink : color.text.primary },
                ]}
              />
            ))}
          </Chip>
        );
      })}
    </View>
  );
}

/** Schriftgröße stufenlos von 90 % bis 130 % (Daria, 07.11.2026). Ziehen oder Tippen auf die Leiste. */
function SizeSlider({ value, onChange }: { value: number; onChange: (size: number) => void }) {
  const [trackW, setTrackW] = useState(0);
  const start = useRef({ x: 0, value: 1 });
  const range = SHEET_SIZE_MAX - SHEET_SIZE_MIN;
  const clamp = (v: number) => Math.round(Math.min(SHEET_SIZE_MAX, Math.max(SHEET_SIZE_MIN, v)) * 100) / 100;
  const ratio = (value - SHEET_SIZE_MIN) / range;
  const KNOB = 22;
  return (
    <View style={styles.sizeRow}>
      {/* Kleines und großes „A“ zeigen die Spanne des Reglers, sie sind Bild statt Text: zwei Stufen der Skala */}
      <Text style={[styles.sizeA, { fontSize: typeScale.small }]}>A</Text>
      <View
        style={styles.track}
        onLayout={(e) => setTrackW(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => {
          const v = trackW ? clamp(SHEET_SIZE_MIN + ((e.nativeEvent.locationX - KNOB / 2) / (trackW - KNOB)) * range) : value;
          start.current = { x: e.nativeEvent.pageX, value: v };
          if (v !== value) onChange(v);
        }}
        onResponderMove={(e) => {
          if (!trackW) return;
          const v = clamp(start.current.value + ((e.nativeEvent.pageX - start.current.x) / (trackW - KNOB)) * range);
          if (v !== value) onChange(v);
        }}
        accessibilityRole="adjustable"
        accessibilityLabel={t('Schriftgröße')}
        accessibilityValue={{ text: `${Math.round(value * 100)} %` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => onChange(clamp(value + (e.nativeEvent.actionName === 'increment' ? 0.05 : -0.05)))}
      >
        <View style={styles.trackLine} pointerEvents="none" />
        <View
          pointerEvents="none"
          style={[styles.knob, { width: KNOB, height: KNOB, borderRadius: KNOB / 2, left: ratio * Math.max(0, trackW - KNOB) }]}
        />
      </View>
      {/* Kleines und großes „A“ zeigen die Spanne des Reglers, sie sind Bild statt Text: zwei Stufen der Skala */}
      <Text style={[styles.sizeA, { fontSize: typeScale.section }]}>A</Text>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  // Höchstens so breit wie das Blatt im Feed, links an der Linie des Formulars (SHEET_EDITOR_MAX_WIDTH)
  editor: { gap: space[12], width: '100%', maxWidth: SHEET_EDITOR_MAX_WIDTH },
  fonts: { gap: space[8] },
  tools: { flexDirection: 'row', alignItems: 'center', gap: space[16] },
  alignRow: { flexDirection: 'row', gap: space[8] },
  // Chip „sheet“ mit fester Breite und gezeichneten Zeilen statt Text
  alignButton: { width: 44, paddingHorizontal: 13, gap: 3 },
  alignLine: { height: 2, borderRadius: 1 },
  // Gleich breit wie die Ausrichtung, das Icon genau in der Mitte (Maria Arkadieff, 21.12.2026)
  stickerButton: { width: 44, paddingHorizontal: 0, alignItems: 'center' },
  sizeRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[8] },
  sizeA: { fontFamily: font.regular, color: color.text.secondary },
  track: { flex: 1, height: 36, justifyContent: 'center', cursor: 'pointer' } as object,
  trackLine: { height: 2, borderRadius: 1, backgroundColor: color.line.hairline },
  knob: { position: 'absolute', top: 7, backgroundColor: color.sheet.paper },
  hero: { alignItems: 'center', justifyContent: 'center' },
  sheet: { backgroundColor: color.sheet.paper, borderRadius: 6, overflow: 'hidden' },
  input: { padding: 0, margin: 0, borderWidth: 0, outlineStyle: 'none' } as object,
  measure: { position: 'absolute', opacity: 0, left: -10000, top: 0 },
  mention: { color: color.sheet.link },
  link: { color: color.sheet.link, textDecorationLine: 'underline' },
  pageNo: { position: 'absolute', fontFamily: font.regular, color: color.sheet.inkMuted },
  nextPart: { color: color.sheet.link },
  // Zwischen den Posts doppelt so viel Luft wie zwischen den Blättern
  dots: { flexDirection: 'row', justifyContent: 'center', gap: space[12], paddingTop: space[8] },
  dotGroup: { flexDirection: 'row', gap: space[6] },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: color.text.secondary, opacity: 0.4 },
  dotActive: { backgroundColor: color.text.primary },
  full: { ...text.bodySm, color: color.accent.error },
}));

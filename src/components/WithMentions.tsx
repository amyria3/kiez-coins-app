import { Fragment, useState } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';

import type { Challenge } from '../data/types';
import { weChallengeText } from '../data/weChallenge';
import { color, font, typeScale } from '@kiezcoins/ui/theme/tokens';
import { appLook } from '@kiezcoins/ui/theme/look';
import { Text } from '@kiezcoins/ui/components/T';
import { usePrivateSignal } from '@kiezcoins/ui/theme/signal';
import { MentionText } from './Mentions';

/**
 * Feste Marke vor jedem Beitrag „Bild“ (Daria, 27.10.2026). Wie #vorher und #nachher in allen Sprachen gleich.
 * Sie steht nicht im gespeicherten Text, die App setzt sie beim Anzeigen davor. So tragen auch ältere Bilder sie.
 */
export const PHOTO_TAG = '#InDiesemMoment';
/** #InDiesemMoment in Rosa, #vorher und #nachher bleiben lila (Daria, 2026-11-09) */
// Mono: Tinte statt Herzrot, Rot wirkt dort wie ein Fehler (Daria, 2026-11-28: „Rot wirkt wie error“)
export const tagColor = (tag: string) => (tag === PHOTO_TAG && !appLook.isMono ? color.accent.affection : color.accent.primary);
/** Wie `tagColor`, unter „Privat“ / „Me & Myself“ aber alle Marken gelb (Daria, 2026-11-13) */
export function useTagColor(): (tag: string) => string {
  const signal = usePrivateSignal();
  return signal ? () => color.accent.private : tagColor;
}

/**
 * Text eines Beitrags zum Anzeigen: bei „Bild“ mit #InDiesemMoment vorn, auch ohne eigenen Text.
 * We-Challenge: #vorher vor der Beschreibung, nach dem Bestätigen #nachher vor der Notiz (Daria, 27.10.2026).
 */
export function postText(challenge: Challenge): string {
  if (challenge.type === 'individual') return weChallengeText(challenge);
  const own = challenge.text?.trim() ?? '';
  // Post nur mit Text: keine Marke, der Text steht auf den Blättern
  // Rätsel: keine Marke, das Belohnungsbild sehen nur Lösende (Daria, 12.12.2026)
  if (challenge.type !== 'photo' || challenge.pages?.length || challenge.riddle) return own;
  return own ? `${PHOTO_TAG} ${own}` : PHOTO_TAG;
}

const TAGS = ['#vorher', '#nachher', PHOTO_TAG];

/**
 * Text eines Posts mit Hervorhebungen (verschachteltes Text):
 * - @-Namen bekannter Personen in color/text/mention, ein Tipp öffnet das Profil (Daria, 2026-11-29, wie in Kommentaren).
 *   Ein @-Wort, dessen Person die App nicht kennt, bleibt farbig, aber ohne Link.
 * - Die Marken #vorher/#nachher in color/accent/primary, #InDiesemMoment in color/accent/affection.
 */
export function WithMentions({ value }: { value: string }) {
  const tagColor = useTagColor();
  const renderPlain = (plain: string, key: number) => (
    <Fragment key={key}>
      {plain.split(/(@[\p{L}\p{N}_]+|#vorher\b|#nachher\b|#InDiesemMoment\b)/u).map((part, i) =>
        part.startsWith('@') ? (
          <Text key={i} style={{ color: color.text.mention }}>
            {part}
          </Text>
        ) : TAGS.includes(part) ? (
          // Hashtags in Lila (Daria, 2026-11-07), in der Schrift der Texte über dem Bild wie Ort und Titel (Daria, 2026-11-08)
          <Text key={i} noTranslate style={{ color: tagColor(part), fontFamily: font.onPhoto }}>
            {part}
          </Text>
        ) : (
          part
        ),
      )}
    </Fragment>
  );
  return <MentionText value={value} renderPlain={renderPlain} />;
}

/** Höchstens so viele Zeilen Text unter einer Me- oder We-Challenge im Feed, #vorher und #nachher zusammen (Daria, 2026-11-09) */
const BEFORE_AFTER_LINES = 3;

/**
 * Text unter einer Me- oder We-Challenge im Feed: #vorher mit Text und, sobald es ihn gibt, #nachher mit Text, zusammen
 * höchstens drei Zeilen. #nachher beginnt immer auf einer eigenen Zeile und bleibt sichtbar: Der Vorher-Text bekommt
 * eine oder zwei Zeilen, je nachdem wie lang er ist, der Nachher-Text den Rest.
 */
export function BeforeAfterText({ value, style }: { value: string; style: StyleProp<TextStyle> }) {
  const [textWidth, setWidth] = useState(0);
  const match = /(^|\s)#nachher\b/.exec(value);
  const before = (match ? value.slice(0, match.index) : value).trim();
  const after = match ? value.slice(match.index).trim() : '';
  if (!after) {
    return (
      <Text style={style} numberOfLines={BEFORE_AFTER_LINES}>
        <WithMentions value={before} />
      </Text>
    );
  }
  // Grobe Schätzung der Zeilen für den Vorher-Text: Zeichen pro Zeile aus Breite und Schriftgröße
  const fontSize = StyleSheet.flatten(style)?.fontSize ?? typeScale.body;
  const perLine = textWidth ? Math.max(10, Math.floor(textWidth / (fontSize * 0.52))) : 40;
  const beforeLines = before ? Math.min(BEFORE_AFTER_LINES - 1, Math.max(1, Math.ceil(before.length / perLine))) : 0;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {before ? (
        <Text style={style} numberOfLines={beforeLines}>
          <WithMentions value={before} />
        </Text>
      ) : null}
      <Text style={style} numberOfLines={BEFORE_AFTER_LINES - beforeLines}>
        <WithMentions value={after} />
      </Text>
    </View>
  );
}

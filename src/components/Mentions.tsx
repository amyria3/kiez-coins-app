import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type NativeSyntheticEvent,
  type StyleProp,
  type TextInputSelectionChangeEventData,
  type TextStyle,
} from 'react-native';
import { useRouter } from 'expo-router';

import { useFriends } from '../data/friends';
import { useStore } from '../data/store';
import { t } from '@kiezcoins/sprache/texts';
import type { User } from '../data/types';
import { activeMention, insertMention, mentionSuggestions, splitMentions } from '../lib/mentions';
import { themed, color, radius, space, text } from '@kiezcoins/ui/theme/tokens';
import { Avatar } from './AuthorRow';
import { scrollIntoView } from '@kiezcoins/ui/components/Nudge';
import { Text } from '@kiezcoins/ui/components/T';

/**
 * Erwähnungen mit @ (Daria, 2026-11-29: in Posts wie in Kommentaren). Ein Baukasten für alle Textfelder:
 * `useMentionField` merkt sich den Cursor und setzt den gewählten Namen ein, `MentionSuggestions` zeigt die Liste,
 * `MentionText` hebt bekannte Namen hervor und öffnet beim Tippen das Profil.
 * Gespeichert wird nur der Text mit „@Name“. Wer erwähnt ist, liest die Datenbank daraus
 * (Migration 20261129000100_erwaehnungen, Tabelle `mentions`) und schickt der Person eine Nachricht.
 */

/**
 * Wen man erwähnen kann, die Wichtigsten zuerst: `first` (z. B. Leute am Beitrag), dann Freund:innen, dann alle
 * anderen bekannten Personen nach Namen. Nie sich selbst, Gruppenkonten oder Blockierte.
 * Gruppe: nur ihre Mitglieder, denn nur sie sehen den Post. `off`: keine Vorschläge (Post nur für mich).
 */
export function useMentionCandidates({ first, groupId, off }: { first?: string[]; groupId?: string; off?: boolean } = {}): User[] {
  const { users, currentUserId, blockedIds, groups } = useStore();
  const friends = useFriends();
  return useMemo(() => {
    if (off) return [];
    const known = new Map<string, User>();
    for (const u of [...users, ...(friends?.friends ?? [])]) if (!known.has(u.id)) known.set(u.id, u);
    const members = groupId ? new Set(groups.find((g) => g.id === groupId)?.members.map((m) => m.userId) ?? []) : null;
    const ranked = [...(first ?? []), ...(friends?.friends ?? []).map((f) => f.id)];
    const rank = (id: string) => {
      const i = ranked.indexOf(id);
      return i < 0 ? ranked.length : i;
    };
    return [...known.values()]
      .filter((u) => u.id !== currentUserId && !u.group && !blockedIds.includes(u.id) && (!members || members.has(u.id)))
      .sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name));
  }, [users, friends, currentUserId, blockedIds, groups, groupId, first, off]);
}

/**
 * Cursor und Vorschläge für ein Textfeld. Die Rückgabe `input` kommt auf das TextInput,
 * `suggestions` und `pick` an `MentionSuggestions`.
 */
export function useMentionField(value: string, onChange: (next: string) => void, candidates: User[]) {
  const [cursor, setCursor] = useState(value.length);
  // Nur direkt nach dem Einsetzen eines Namens gesetzt, damit der Cursor hinter dem Namen landet
  const [selection, setSelection] = useState<{ start: number; end: number } | undefined>();
  const [focused, setFocused] = useState(false);
  const mention = focused && candidates.length ? activeMention(value, cursor) : null;
  const found = mention ? mentionSuggestions(candidates, mention.query) : [];
  // Name schon ganz getippt: keine Liste mehr
  const suggestions =
    found.length === 1 && found[0].name.toLocaleLowerCase() === mention?.query.toLocaleLowerCase() ? [] : found;
  const pick = (user: User) => {
    if (!mention) return;
    const next = insertMention(value, mention.start, cursor, user.name);
    onChange(next.text);
    setCursor(next.cursor);
    setSelection({ start: next.cursor, end: next.cursor });
  };
  const input = {
    selection,
    onChangeText: (next: string) => {
      onChange(next);
      // Beim Tippen steht der Cursor meist am Ende; onSelectionChange korrigiert das gleich danach
      if (next.length !== value.length) setCursor((c) => Math.max(0, Math.min(next.length, c + next.length - value.length)));
    },
    onSelectionChange: (e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
      setCursor(e.nativeEvent.selection.end);
      if (selection) setSelection(undefined);
    },
    onFocus: () => setFocused(true),
    // Später, damit ein Tipp auf einen Vorschlag noch ankommt
    onBlur: () => setTimeout(() => setFocused(false), 200),
  };
  return { input, suggestions, pick };
}

/** Liste der Vorschläge unter oder über dem Feld. Leer: nichts. */
export function MentionSuggestions({
  suggestions,
  onPick,
  reveal = true,
}: {
  suggestions: User[];
  onPick: (user: User) => void;
  /** Liste beim Erscheinen ganz ins Bild holen, falls sie unter der Tastatur oder dem Knopf unten läge */
  reveal?: boolean;
}) {
  const box = useRef<View>(null);
  const open = suggestions.length > 0;
  useEffect(() => {
    if (!open || !reveal) return;
    const id = setTimeout(() => scrollIntoView(box.current, 'end'), 50);
    return () => clearTimeout(id);
  }, [open, reveal]);
  if (!open) return null;
  return (
    <View ref={box} style={styles.suggestions} accessibilityRole="menu">
      {suggestions.map((user) => (
        <Pressable
          key={user.id}
          onPress={() => onPick(user)}
          accessibilityRole="menuitem"
          accessibilityLabel={t('{name} markieren', { name: user.name })}
          style={({ pressed }) => [styles.suggestion, pressed && styles.pressed]}
        >
          <Avatar user={user} diameter={28} badge={false} />
          <Text noTranslate style={styles.suggestionName} numberOfLines={1}>
            {user.name}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/**
 * Text mit hervorgehobenen @-Namen bekannter Personen, auch mit Leerzeichen („@Simon the Cat“). Ein Tipp auf den
 * Namen öffnet das Profil. Steht in einem `Text`; `renderPlain` formt die übrigen Stücke (z. B. Marken, Links).
 */
export function MentionText({
  value,
  renderPlain,
  linkStyle,
}: {
  value: string;
  renderPlain?: (text: string, key: number) => ReactNode;
  linkStyle?: StyleProp<TextStyle>;
}) {
  const router = useRouter();
  const { users } = useStore();
  const parts = useMemo(() => splitMentions(value, users.filter((u) => !u.group)), [value, users]);
  return (
    <>
      {parts.map((part, i) =>
        part.user ? (
          <Text
            key={i}
            noTranslate
            style={[styles.mention, linkStyle]}
            onPress={(e) => {
              // Im Feed liegt der Text in einer Karte, die sonst den Post öffnet
              e?.stopPropagation?.();
              router.push({ pathname: '/user/[id]', params: { id: part.user!.id } });
            }}
            accessibilityRole="link"
            accessibilityLabel={t('Profil von {name}', { name: part.user.name })}
          >
            {part.text}
          </Text>
        ) : renderPlain ? (
          renderPlain(part.text, i)
        ) : (
          part.text
        ),
      )}
    </>
  );
}

const styles = themed(() => StyleSheet.create({
  suggestions: {
    paddingVertical: space[4],
    borderRadius: radius.lg,
    backgroundColor: color.bg.surface,
  },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: space[12], paddingVertical: space[6], paddingHorizontal: space[16] },
  pressed: { opacity: 0.6 },
  suggestionName: { ...text.body, color: color.text.primary, flex: 1 },
  mention: { color: color.text.mention },
}));

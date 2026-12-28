import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';


import { CHAT_GAP_SAME, KATER_AVATAR, Notice } from '@kiezcoins/ui/components/Content';

import { themed, color, radius, space, text } from '@kiezcoins/ui/theme/tokens';
import { FEED_INSET } from '@kiezcoins/ui/theme/layout';
import { HINT_SESSIONS } from '../data/hints';

/**
 * Hinweis unter dem Umschalter „Privat / Gruppe / Kiez“ (UX-Audit, Daria, 27.10.2026): wer sieht, was Du hier postest.
 * Sichtbar in den ersten Sitzungen (`HINT_SESSIONS`, siehe unten).
 * Texte von Daria (27.10.2026). Gruppe = nur Mitglieder laut Policy „Challenges lesen“.
 */
export type Audience = 'private' | 'kiez' | 'groups' | 'everywhere';

/** Zwei Zeilen je Reiter (Texte von Daria, 30.10.2026) */
const MESSAGE: Record<Audience, [string, string]> = {
  private: ['Das ist Dein privater Bereich.', 'Diese Posts siehst nur Du.'],
  groups: ['Was Du in einer Gruppe postest, sehen alle Gruppenmitglieder.', 'Du kannst aber auch einen Post als Entwurf speichern.'],
  kiez: ['Deine Posts im Kiez sehen alle im Umkreis von 5 km.', 'Du kannst aber auch einen Post als Entwurf speichern.'],
  everywhere: ['Deine Posts hier sehen alle Nutzer:innen von KiezCoins.', 'Wähle stattdessen Kiez, Gruppen oder Privat.'],
};

/**
 * Sichtbar in den ersten `HINT_SESSIONS` Sitzungen, danach dauerhaft weg (Daria, 30.10.2026: fünf; Maria, 2026-12-20: zwei,
 * als eine Zahl für alle Hinweise dieser Art). Das Kreuz blendet den Hinweis
 * nur für die laufende Sitzung aus. Im Kiez-Look hat jede Nachricht ein eigenes Kreuz (Daria, 2026-11-09). Eine Sitzung beginnt mit dem Start der App oder wenn sie nach mindestens
 * 30 Minuten im Hintergrund wieder nach vorn kommt. Gezählt wird pro Gerät.
 */
const NEW_SESSION_AFTER_MS = 30 * 60 * 1000;
const SESSION_KEY = 'kiez-hinweis-sitzungen';

let session = 0; // 0 = noch nicht gelesen
/** Geschlossene Zeilen je Reiter, als `audience:index` */
let closed = new Set<string>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

async function startSession() {
  let count = 0;
  try {
    count = Number(await AsyncStorage.getItem(SESSION_KEY)) || 0;
  } catch {
    // ohne Speicher: wie eine erste Sitzung
  }
  session = count + 1;
  closed = new Set();
  AsyncStorage.setItem(SESSION_KEY, String(session)).catch(() => {});
  notify();
}

let started = false;
let backgroundSince: number | null = null;
function ensureStarted() {
  if (started) return;
  started = true;
  startSession();
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      if (backgroundSince !== null && Date.now() - backgroundSince >= NEW_SESSION_AFTER_MS) startSession();
      backgroundSince = null;
    } else if (backgroundSince === null) {
      backgroundSince = Date.now();
    }
  });
}

const key = (audience: Audience, line: number) => `${audience}:${line}`;

/** [sichtbar, alles schließen, geschlossene Zeilen, eine Zeile schließen] */
export function useAudienceHint(audience: Audience): [boolean, () => void, number[], (line: number) => void] {
  const [, rerender] = useState(0);
  useEffect(() => {
    ensureStarted();
    const listener = () => rerender((n) => n + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
  const lines = MESSAGE[audience].map((_, i) => i);
  const hidden = lines.filter((i) => closed.has(key(audience, i)));
  const visible = session > 0 && session <= HINT_SESSIONS && hidden.length < lines.length;
  const dismissLine = (line: number) => {
    closed.add(key(audience, line));
    notify();
  };
  const dismiss = () => {
    lines.forEach((i) => closed.add(key(audience, i)));
    notify();
  };
  return [visible, dismiss, hidden, dismissLine];
}

export function AudienceHint({
  audience,
  onClose,
  hidden = [],
  onCloseLine,
  aside = false,
}: {
  audience: Audience;
  /** In der rechten Spalte am Desktop: ohne den Rand der Feed-Zeile, die Spalte gibt ihn vor */
  aside?: boolean;
  onClose: () => void;
  /** Bereits geschlossene Zeilen (Kiez-Look) */
  hidden?: number[];
  /** Schließt eine Zeile; ohne diese Funktion schließt jedes Kreuz den ganzen Hinweis */
  onCloseLine?: (line: number) => void;
}) {
  // Kiez-Look: Systemmeldung als hellblaue Chatblasen, je Zeile eine Nachricht mit eigenem Kreuz (Daria, 2026-11-09).
  // Jede Blase trägt den Zipfel, da jede ihren Avatar hat.
  const shown = MESSAGE[audience].map((line, i) => ({ line, i })).filter(({ i }) => !hidden.includes(i));
  return (
    <View style={[aside ? null : styles.wrap, styles.bubbles]}>
      {shown.map(({ line, i }) => (
        // In der Spalte unter dem Gruß des Katers: Avatar-Platz so breit wie der Kater, damit die Blasen bündig stehen
        <Notice key={line} feed message={line} onClose={onCloseLine ? () => onCloseLine(i) : onClose} avatarSlot={aside ? KATER_AVATAR : undefined} />
      ))}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { paddingHorizontal: FEED_INSET, paddingVertical: 0 },
  // Zwei Nachrichten derselben Seite: kleiner Abstand (Daria, 2026-11-09)
  bubbles: { gap: CHAT_GAP_SAME },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[8],
    paddingVertical: space[4],
    // Ohne Icon (Daria, 27.10.2026)
    paddingLeft: space[16],
    paddingRight: space[4],
    borderRadius: radius.lg,
    backgroundColor: color.bg.surface,
  },
  texts: { flex: 1, paddingVertical: space[4] },
  text: { ...text.caption, color: color.text.primary },
}));

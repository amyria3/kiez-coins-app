import { useEffect, useRef, useState } from 'react';
import type { TextInput } from 'react-native';
import { useRouter } from 'expo-router';

import { Button } from '../../components/Button';
import { Notice } from '../../components/Content';
import { TextField } from '../../components/Form';
import { FieldSuggestions } from '../../components/FieldSuggestions';
import { GenderChoice } from '../../components/GenderChoice';
import type { Gender } from '../../data/types';
import { SubScreen } from '../../components/Screen';
import { useAuth } from '../../data/auth';
import { saveHandle, takenHandles } from '../../data/remote';
import { useStore } from '../../data/store';
import { useNudge } from '../../components/Nudge';
import { useGoBack } from '../../lib/goBack';
import { t } from '../../data/texts';
import { useLook } from '../../theme/look';

// Kater-Vorschläge aus zwei Wortlisten. Die App schlägt nur Namen vor, die noch frei sind (Daria, 28.10.2026).
const NAMES = [
  'Käpt’n Kompost', 'Rostige Rosi', 'Flinke Flora', 'Kesse Kastanie', 'Muntere Möwe', 'Stille Eule',
  'Bunte Hummel', 'Schlaue Schnecke', 'Tapfere Tulpe', 'Wilder Wilhelm', 'Fixer Felix', 'Kühne Kelle',
  'Fröhliche Frida', 'Leise Laterne', 'Brave Brezel', 'Muntere Mira', 'Flotte Lotte', 'Gute Gießkanne',
  'Heitere Hilde', 'Schneller Schorsch', 'Rote Rübe', 'Lustiger Lurch', 'Sanfte Socke', 'Mutige Maus',
];
const SHOWN = 3;

/** Vorschläge in der Sprache der App, damit Feld und Auswahl denselben Namen zeigen */
function candidates(count: number): string[] {
  return NAMES.map((n) => t(n)).sort(() => Math.random() - 0.5).slice(0, count);
}

/**
 * Route `onboarding/handle`. Figma: `onboarding/deckname`. Deckname ist öffentlich und einmalig.
 * Seit 28.10.2026 (Daria) auch das grammatische Geschlecht auf dieser Seite; der Schritt „Ansprache“ entfällt.
 */
export default function Handle() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { profile, mode, dispatch } = useStore();
  const userId = useAuth().session?.user.id;
  const [handle, setHandle] = useState(profile.handle || '');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [gender, setGender] = useState<Gender>(profile.gender ?? 'person');

  // Vorschläge schweben im leeren Feld, das Feld startet deshalb leer (Daria, 20.12.2026).
  // Vorschläge erst zeigen, wenn klar ist, dass sie frei sind. Klappt die Prüfung nicht, gibt es keine Vorschläge.
  useEffect(() => {
    let active = true;
    const pool = candidates(12);
    (async () => {
      const taken = mode === 'live' ? await takenHandles(pool) : new Set<string>();
      if (!active || !taken) return;
      // Die kürzesten freien, damit alle drei in eine Zeile des Felds passen; danach wieder gemischt
      const free = pool
        .filter((c) => !taken.has(c.toLowerCase()))
        .sort((a, b) => a.length - b.length)
        .slice(0, SHOWN)
        .sort(() => Math.random() - 0.5);
      setSuggestions(free);
    })();
    return () => {
      active = false;
    };
  }, [mode]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const handleField = useNudge();
  const inputRef = useRef<TextInput>(null);

  const next = async () => {
    // Deckname gleich speichern, damit „gibt es schon“ hier auffällt und nicht erst später.
    if (mode === 'live' && userId) {
      setBusy(true);
      const failure = await saveHandle(userId, handle);
      setBusy(false);
      if (failure) {
        setError(failure);
        return;
      }
    }
    dispatch({ type: 'updateProfile', patch: { handle: handle.trim(), gender } });
    router.push('/onboarding/kiez');
  };

  return (
    <SubScreen
      title="Deckname"
      subtitle="Schritt 2 von 5"
      navigation="back"
      onLeadingPress={() => (goBack())}
      actions={<Button busy={busy} label="Weiter" onPress={next} disabled={!handle.trim() || busy} whyDisabled={() => !busy && handleField.nudge('Wähle einen Decknamen.')} />}
    >
      <Notice message="Welchen Decknamen möchtest Du?" />
      <TextField
        label="Deckname (Nickname)" required
        nudge={handleField}
        helperText="Öffentlich sichtbar."
        error={error}
        value={handle}
        onChangeText={(value) => {
          setHandle(value);
          setError(undefined);
        }}
        maxLength={30}
        autoCorrect={false}
        inputRef={inputRef}
        // Solange die Vorschläge im Feld schweben, stünde der Cursor unter dem ersten
        caretHidden={!handle && suggestions.length > 0}
        inside={
          suggestions.length ? (
            <FieldSuggestions
              names={suggestions}
              empty={!handle}
              onPick={(s) => {
                setHandle(s);
                setError(undefined);
                handleField.clear();
                // Danach bleibt der Cursor am Ende im Feld, damit man den Namen gleich ändern kann (Daria, 20.12.2026)
                requestAnimationFrame(() => {
                  inputRef.current?.focus();
                  inputRef.current?.setSelection?.(s.length, s.length);
                });
              }}
            />
          ) : undefined
        }
      />
      {/* Statt der Fragen „Was ist ein Deckname?“ und „Wo ändere ich meinen Decknamen?“ (Daria, 20.12.2026) */}
      <Notice message="Deinen Decknamen kannst Du später jederzeit ändern." />
      <GenderChoice value={gender} onChange={setGender} />
    </SubScreen>
  );
}

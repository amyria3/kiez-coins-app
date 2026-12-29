import { useEffect, useRef, useState } from 'react';

import { loadEntryNote, NOTE_MAX, saveEntryNote } from '@kiezcoins/daten/data/entryNotes';
import type { TravelKind } from '@kiezcoins/daten/data/travel';
import { TextField } from '@kiezcoins/ui/components/Form';
import { useSaveMarks } from '@kiezcoins/ui/components/SaveMark';

/**
 * „Notiz“ unter „Nur für Dich“ (Blatt G, Maria Arkadieff, 2026-12-28): eigene Notiz zu einem Termin, auch aus Google
 * oder einem gemeinsamen Kalender. Speichert beim Verlassen des Felds, leer löscht. Ohne Netz oder Tabelle fehlt das
 * Feld, statt eine Eingabe anzubieten, die nicht ankommt. `label`: im Formular „Notiz (nur für Dich)“, wie die Fahrzeit.
 */
export function NoteField({ kind, id, label = 'Notiz' }: { kind: TravelKind; id: string; label?: string }) {
  const [note, setNote] = useState<string | null>(null);
  const saved = useRef('');
  const saves = useSaveMarks();
  useEffect(() => {
    let alive = true;
    setNote(null);
    loadEntryNote(kind, id).then((n) => {
      if (!alive || n === null) return;
      saved.current = n;
      setNote(n);
    });
    return () => {
      alive = false;
    };
  }, [kind, id]);
  if (note === null) return null;
  const save = () => {
    if (note.trim() === saved.current.trim()) return;
    const next = note;
    void saves.track('note', saveEntryNote(kind, id, next)).then((ok) => {
      if (ok) saved.current = next;
    });
  };
  return <TextField label={label} placeholder="Was Du Dir dazu merken willst" value={note} onChangeText={setNote} onBlur={save} saveState={saves.mark('note')} maxLength={NOTE_MAX} multiline />;
}

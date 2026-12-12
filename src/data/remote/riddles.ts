import { supabase } from '../../lib/supabase';

import { check } from './mapping';
import type { ChallengeRow } from './rows';

// ---------------------------------------------------------------------------
// Rätsel (Daria, 10.12.2026, Migration 20261210000100_raetsel)
//
// Ein Rätsel ist ein Bild- oder Text-Post mit Frage. Nach dem Veröffentlichen steht in `challenges` nur die Frage;
// Foto, Text auf dem Foto, Blätter und Text liegen in `riddles`. Die Datenbank gibt diese Zeile nur der Person, die
// das Rätsel gestellt hat, und denen, die es gelöst haben. Die App legt sie beim Laden in die Zeile des Posts zurück,
// damit die Fotos signiert werden; `toChallenge` macht daraus `riddle.reward`, der Post bleibt das Rätselblatt und die
// Belohnung erscheint als Kommentar der Krabbe (Daria, 12.12.2026).
// ---------------------------------------------------------------------------

type RiddleRow = {
  challenge_id: string;
  answers: string[];
  body: string;
  image_path: string | null;
  extra_image_paths: string[] | null;
  photo_text: string | null;
  photo_text_x: number | null;
  photo_text_y: number | null;
  pages: string[] | null;
  sheet_font: string | null;
  /** Sticker der Belohnung (Migration 20261212000100); fehlt die Spalte noch, bleiben sie in der Zeile des Posts */
  stickers?: unknown;
};

/**
 * Inhalt gelöster und eigener Rätsel in die Zeilen legen, vor dem Signieren der Fotos. Ohne Zeile in `riddles`
 * bleibt der Post ein ungelöstes Rätsel. Fehlt die Tabelle noch (Migration nicht eingespielt), bleibt alles, wie es ist.
 */
export async function withRiddles<T extends ChallengeRow>(rows: T[]): Promise<T[]> {
  const ids = rows.filter((r) => r.riddle_question && r.status !== 'draft').map((r) => r.id);
  if (!ids.length) return rows;
  const { data, error } = await supabase.from('riddles').select('*').in('challenge_id', ids);
  if (error) return rows;
  const byId = new Map(((data ?? []) as RiddleRow[]).map((r) => [r.challenge_id, r]));
  return rows.map((row) => {
    const r = byId.get(row.id);
    if (!r) return row;
    return {
      ...row,
      body: r.body,
      image_path: r.image_path,
      extra_image_paths: r.extra_image_paths ?? [],
      photo_text: r.photo_text,
      photo_text_x: r.photo_text_x,
      photo_text_y: r.photo_text_y,
      pages: r.pages,
      sheet_font: r.sheet_font,
      stickers: r.stickers ?? row.stickers,
      riddle_answers: r.answers,
      riddle_solved: true,
    };
  });
}

export type RiddleResult = { solved: true } | { solved: false; retryAt?: string };

/** Lösung prüfen. Der Vergleich läuft auf dem Server (solve_riddle), die App kennt die Lösung vorher nicht. */
export async function solveRiddle(id: string, guess: string): Promise<RiddleResult> {
  const { data } = check(await supabase.rpc('solve_riddle', { p_challenge_id: id, p_guess: guess }));
  const res = (data ?? {}) as { solved?: boolean; retry_at?: string };
  return res.solved ? { solved: true } : { solved: false, retryAt: res.retry_at };
}

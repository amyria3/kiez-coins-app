import { supabase } from '@kiezcoins/daten/lib/supabase';

import { t } from '@kiezcoins/sprache/texts';
import type {
  Challenge,
  ChallengeStatus,
  ImageSource,
  Participant,
  Payout,
  PayoutLine,
  PayoutShare,
  RiddleReward,
  User,
} from '../types';
import { parseStickers } from '../stickerPlacement';
import { photoUrl } from './photos';
import { parseVideoRows, withVideo } from '../video';
import { ChallengeRow, PayoutLineRow, PayoutRow, ProfileRow, ShareRow } from './rows';

export { photoUrl };

// ---------------------------------------------------------------------------
// Umwandlung in die Typen der App
// ---------------------------------------------------------------------------

export const FALLBACK_NAME = 'Neue Crew';

export function toPayout(row: PayoutRow): Payout {
  return { accountHolder: row.account_holder ?? '', iban: row.iban ?? '', paypal: row.paypal ?? undefined };
}

export function toUser(row: ProfileRow, payout?: Payout): User {
  const name = row.handle ?? FALLBACK_NAME;
  return {
    id: row.id,
    name,
    firstName: name,
    avatar: photoUrl(row.avatar_path),
    location: row.kiez ?? undefined,
    group: row.is_group,
    gender: row.gender ?? undefined,
    payout,
    test: row.is_test ?? undefined,
  };
}

function toShare(row: ShareRow | undefined): PayoutShare | undefined {
  if (!row) return undefined;
  return { method: row.method, payout: toPayout(row) };
}

/**
 * Freigaben einer Challenge: die eigene (oder bei der Erstellerin die der ersten Person) und alle je Person.
 */
function toShares(row: ChallengeRow, shares: ShareRow[] | undefined, userId?: string) {
  if (!shares?.length) return {};
  const byUser: Record<string, PayoutShare> = {};
  for (const s of shares) if (s.user_id) byUser[s.user_id] = toShare(s)!;
  const own =
    shares.find((s) => s.user_id && s.user_id === userId) ??
    shares.find((s) => s.user_id && s.user_id === row.assignee_id) ??
    shares[0];
  return { payoutShare: toShare(own), payoutShares: Object.keys(byUser).length ? byUser : undefined };
}

const toPayoutLine = (r: PayoutLineRow): PayoutLine => ({
  userId: r.user_id,
  amountCents: r.amount_cents,
  paidMarkedAt: r.paid_marked_at ?? undefined,
  paidAt: r.paid_at ?? undefined,
});

/** Auszahlungen je Challenge (Migration 20261028000400). Bei einem Fehler leer. */
export async function loadPayoutLines(challengeIds: string[]): Promise<Map<string, PayoutLine[]>> {
  const byChallenge = new Map<string, PayoutLine[]>();
  if (!challengeIds.length) return byChallenge;
  const { data, error } = await supabase
    .from('challenge_payouts')
    .select('challenge_id, user_id, amount_cents, paid_marked_at, paid_at')
    .in('challenge_id', challengeIds);
  if (error) return byChallenge;
  for (const r of (data ?? []) as PayoutLineRow[]) {
    const list = byChallenge.get(r.challenge_id) ?? [];
    list.push(toPayoutLine(r));
    byChallenge.set(r.challenge_id, list);
  }
  return byChallenge;
}

/** Standbild eines Slides, mit Video, wenn an dieser Stelle eins liegt (Migration 20261222000600) */
function slideOf(row: ChallengeRow, slot: number, poster: ImageSource | undefined): ImageSource | undefined {
  const video = poster ? parseVideoRows(row.videos).find((v) => v.slot === slot) : undefined;
  return video && poster ? withVideo(poster, { key: video.key, until: video.until, post: row.id }) : poster;
}

/** Status, in denen es Auszahlungen gibt */
export const PAYMENT_STATUSES = new Set<ChallengeStatus>(['payment_open', 'paid_marked', 'paid']);

export function toChallenge(
  row: ChallengeRow,
  extra: {
    liked: boolean;
    operationName?: string;
    shares?: ShareRow[];
    participants?: Participant[];
    payouts?: PayoutLine[];
    userId?: string;
  },
): Challenge {
  return withRiddleReward(row, {
    id: row.id,
    type: row.type,
    title: row.title,
    text: row.body,
    challengeText: row.challenge_text ?? undefined,
    authorId: row.author_id,
    assigneeId: row.assignee_id ?? undefined,
    maxParticipants: row.max_participants ?? undefined,
    joinMode: row.join_mode ?? undefined,
    participants: extra.participants,
    location: row.location,
    coords: row.lat != null && row.lng != null ? { latitude: row.lat, longitude: row.lng } : undefined,
    kiez: row.kiez ?? undefined,
    bountyAmount: row.bounty_amount ?? undefined,
    status: row.status,
    image: slideOf(row, 0, photoUrl(row.image_path)),
    imagePath: row.image_path ?? undefined,
    groupId: row.group_id ?? undefined,
    showcase: row.showcase
      ? { id: row.showcase.id, name: row.showcase.name, logo: photoUrl(row.showcase.logo_path), // Im Feed der Gruppe nur mit „Auch in unserer Gruppe posten“ (S10)
          groupId: row.in_group === false ? undefined : row.showcase.group_id }
      : undefined,
    private: row.visibility === 'private' || undefined,
    localOnly: row.local_only || undefined,
    veryPrivate: row.very_private || undefined,
    photoCaptions: row.photo_captions?.some((c) => c.trim()) ? row.photo_captions.map((c) => c.trim()) : undefined,
    photoText: row.photo_text?.trim()
      ? { text: row.photo_text, x: row.photo_text_x ?? 0.5, y: row.photo_text_y ?? 0.5 }
      : undefined,
    stickers: (() => {
      const list = parseStickers(row.stickers);
      return list.length ? list : undefined;
    })(),
    edensteine: row.edensteine ?? undefined,
    pages: row.pages?.length ? row.pages : undefined,
    sheetFont: row.pages?.length ? (row.sheet_font ?? undefined) : undefined,
    series:
      row.pages?.length && row.series_part && row.series_count
        ? { part: row.series_part, count: row.series_count, nextId: row.next_part_id ?? undefined }
        : undefined,
    routineLabel: row.routine_label ?? undefined,
    riddle: row.riddle_question
      ? {
          question: row.riddle_question,
          // Im Entwurf stehen Inhalt und Lösungen noch in der Zeile
          open: !!row.riddle_solved || row.status === 'draft',
          answers: row.riddle_answers?.length ? row.riddle_answers : undefined,
          font: row.riddle_question_font ?? undefined,
          image: photoUrl(row.riddle_question_image_path),
          imagePath: row.riddle_question_image_path ?? undefined,
          stickers: (() => {
            const list = parseStickers(row.riddle_question_stickers);
            return list.length ? list : undefined;
          })(),
        }
      : undefined,
    extraImages: (row.extra_image_paths ?? []).flatMap((path, i) => {
      const photo = slideOf(row, i + 1, photoUrl(path));
      return photo ? [{ photo, path }] : [];
    }),
    imageBefore: photoUrl(row.image_before_path),
    imageAfter: photoUrl(row.image_after_path),
    imageBeforePath: row.image_before_path ?? undefined,
    imageAfterPath: row.image_after_path ?? undefined,
    beforeText: row.before_text ?? undefined,
    afterText: row.after_text ?? undefined,
    timerStartedAt: row.timer_started_at ?? undefined,
    finishedAt: row.finished_at ?? undefined,
    likedByMe: extra.liked,
    deadline: row.deadline ?? '',
    createdAt: row.created_at,
    closedAt: row.closed_at ?? undefined,
    deletedAt: row.deleted_at ?? undefined,
    acceptedAt: row.accepted_at ?? undefined,
    operationName: extra.operationName,
    report: row.report_photo_path
      ? { photo: photoUrl(row.report_photo_path)!, note: row.report_note ?? undefined }
      : undefined,
    ...toShares(row, extra.shares, extra.userId),
    payouts: extra.payouts,
    comments: [...(row.comments ?? [])]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((c) => ({
        id: c.id,
        authorId: c.author_id,
        body: c.body,
        createdAt: c.created_at,
        replyToId: c.reply_to_id ?? undefined,
        image: photoUrl(c.image_path),
        imagePath: c.image_path ?? undefined,
        riddleSolved: c.riddle_solved || undefined,
      })),
    rejectionReason: row.rejection_reason ?? undefined,
    confirmedAt: row.confirmed_at ?? undefined,
    paidMarkedAt: row.paid_marked_at ?? undefined,
  });
}

/**
 * Veröffentlichtes Rätsel (Daria, 12.12.2026): Der Post bleibt für alle das Rätselblatt, auch nach dem Lösen. Was
 * `withRiddles` aus `riddles` geladen hat, wandert in `riddle.reward` und erscheint als Kommentar der Krabbe.
 */
function withRiddleReward(row: ChallengeRow, c: Challenge): Challenge {
  if (!c.riddle || row.status === 'draft') return c;
  const reward: RiddleReward | undefined = c.riddle.open
    ? {
        image: c.image,
        extraImages: c.extraImages?.length ? c.extraImages : undefined,
        photoText: c.photoText,
        stickers: c.stickers,
        pages: c.pages,
        sheetFont: c.sheetFont,
        text: c.text?.trim() || undefined,
      }
    : undefined;
  // Mit Bild an der Frage zeigt jede Ansicht den Post wie ein Bild: das Foto mit den Stickern der Frage, die Frage als
  // Text darunter (Daria, 12.12.2026). Ohne Bild steht die Frage auf ihrem Blatt.
  const question = c.riddle.image;
  return {
    ...c,
    text: question ? c.riddle.question : '',
    image: question,
    imagePath: undefined,
    extraImages: [],
    photoText: undefined,
    stickers: question ? c.riddle.stickers : undefined,
    pages: undefined,
    sheetFont: undefined,
    riddle: { ...c.riddle, reward },
  };
}

/**
 * Fehler, dessen Text schon für die Person formuliert ist (aus `errorText`). `errorText` gibt ihn unverändert
 * weiter, statt ihn noch einmal als unbekannten Fehler einzupacken.
 */
export class ShownError extends Error {}

/** Technischer Grund eines Fehlers, z. B. „42501: new row violates row-level security policy …“. Leer, wenn keiner da ist. */
export function errorDetail(error: unknown): string {
  const e = error as { message?: string; code?: string; details?: string } | null;
  return [e?.code, e?.message, e?.details].filter(Boolean).join(': ').slice(0, 200);
}

/** Technischer Grund klein unter dem Satz, damit sich die Ursache finden lässt (Daria, 30.10.2026) */
function withDetail(sentence: string, e: unknown) {
  const detail = errorDetail(e);
  return detail ? `${sentence}\n\n(${detail})` : sentence;
}

/**
 * Fehler aus Supabase als Satz, den man der Person zeigen kann. Außer bei eigenen Meldungen der Datenbank
 * (P0001) und bekannten Fällen hängt der technische Grund klein darunter, auch bei fehlenden Rechten.
 */
export function errorText(error: unknown): string {
  if (error instanceof ShownError) return error.message;
  const e = error as { message?: string; hint?: string; code?: string; details?: string } | null;
  if (e?.hint === 'invalid_transition') {
    return t('Das geht gerade nicht mehr. Jemand war schneller oder der Stand hat sich geändert. Die Seite wird neu geladen.');
  }
  // Tagesgrenze für Posts (Maria Arkadieff, 22.12.2026, Migration 20261222000400): 10 stehende Posts am Tag, seit
  // 23.12.2026 dazu 10 gelöschte (Migration 20261223001000)
  if (e?.hint === 'daily_limit') return t('Du hast heute schon 10 Posts angelegt. Morgen geht es weiter.');
  if (e?.hint === 'daily_limit_deleted') return t('Du hast heute schon 20 Posts angelegt, gelöschte zählen mit. Morgen geht es weiter.');
  if (e?.code === 'P0001' && e.message) return t(e.message);
  // Doppelter Eintrag: nur beim Decknamen ein eigener Satz, sonst der allgemeine Fehler
  if (e?.code === '23505' && /profiles_handle_unique/.test(e.message ?? '')) {
    return t('Diesen Decknamen gibt es schon. Suche Dir bitte einen anderen aus.');
  }
  // Fehlende Rechte: Policy (RLS) oder Spaltenrecht. Der Grund steht darunter, z. B. welche Tabelle.
  // Die Frage nach dem Kiez nur bei Challenges, denn nur dort hängt das Recht am Kiez.
  if (e?.code === '42501') {
    const sentence = /challenges/.test(e.message ?? '')
      ? t('Das darfst Du gerade nicht. Hast Du schon Deinen Kiez festgelegt?')
      : t('Das darfst Du gerade nicht.');
    return withDetail(sentence, e);
  }
  if (/fetch|network/i.test(e?.message ?? '')) return t('Keine Verbindung. Prüfe Dein Internet und versuche es noch mal.');
  // Unbekannter Fehler: liegt bei uns, nicht bei der Person. Kein „Versuche es noch mal“, sonst lädt sie zwanzigmal
  // (Daria, 2026-12-02). Der technische Grund steht darunter.
  return withDetail(t('Da ist bei uns etwas schiefgegangen. Der Grund steht darunter.'), e);
}

export function check<T extends { error: unknown }>(result: T): T {
  if (result.error) throw result.error;
  return result;
}


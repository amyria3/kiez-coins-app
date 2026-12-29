/**
 * Dateinamen der Fotos in den zwei Speichern (Migration 20261116000100_private_fotos). Reine Funktionen, ohne Supabase.
 * Öffentliche Fotos heißen `<user-id>/<datei>`, private `<user-id>/p_<datei>`.
 */
export const PHOTO_BUCKET = 'photos';
export const PRIVATE_BUCKET = 'photos-private';
const PRIVATE_MARK = 'p_';

/** Liegt das Foto im privaten Speicher? */
export const isPrivatePath = (path: string) => (path.split('/')[1] ?? '').startsWith(PRIVATE_MARK);

export const bucketOf = (path: string) => (isPrivatePath(path) ? PRIVATE_BUCKET : PHOTO_BUCKET);

/** Fotos eines privaten, sehr privaten oder Gruppen-Posts kommen in den privaten Speicher */
export const isPrivateAudience = (a: { private?: boolean; groupId?: string | null; veryPrivate?: boolean }) =>
  !!a.private || !!a.groupId || !!a.veryPrivate;

/** Neuer Dateiname im eigenen Ordner, mit `p_` für den privaten Speicher */
export const newPhotoPath = (userId: string, isPrivate: boolean, now = Date.now()) =>
  `${userId}/${isPrivate ? PRIVATE_MARK : ''}${now}-${Math.random().toString(36).slice(2, 8)}.jpg`;

/** Gleiches Foto im anderen Speicher: `p_` dazu oder weg. Gleiche Regel wie `photo_name_for` in der Datenbank. */
export const otherPhotoName = (path: string) => {
  const [folder, file = ''] = path.split('/');
  return `${folder}/${isPrivatePath(path) ? file.slice(PRIVATE_MARK.length) : PRIVATE_MARK + file}`;
};

/** Bilder eines Schaufensters: Logo, Titelbild, Bild eines Termins */
export type ShowcasePhoto = 'logo' | 'cover' | 'event';

/**
 * Liegt dieses Bild eines Schaufensters im privaten Speicher? (Daria, 09.12.2026: Fotos konspirativer Gruppen dürfen
 * nirgends abrufbar sein.) Der öffentliche Speicher gibt jede Datei an alle heraus, die ihre Adresse kennen; also darf
 * dort nur liegen, was die Stufe allen zeigt. „Demokratisch“: alles öffentlich. „Etwas exklusiver“: Das Logo bleibt
 * öffentlich, weil alle (auch im Web) Name, Logo und Kurztext sehen und der Link zur Digitalen Visitenkarte es ohne
 * Anmeldung zeigt; Titelbild und Terminbilder sehen nur Mitglieder der Gruppe und angenommene Follower des
 * Schaufensters. „Konspirativ“: alles privat.
 */
export const isPrivateShowcasePhoto = (visibility: string, kind: ShowcasePhoto) =>
  kind === 'logo' ? visibility === 'hidden' : visibility !== 'public';

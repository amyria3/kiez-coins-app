// Direktnachrichten unter Freund:innen (Migration 20261022000600_messages.sql).
// Nur bestätigte Freund:innen schreiben sich. Inhalte verschwinden nach einem Monat.
// Neue Nachrichten kommen über Supabase Realtime; die Zahl ungelesener Nachrichten teilen sich Tab-Leiste und Liste.
import { useEffect, useSyncExternalStore } from 'react';

import { supabase } from '@kiezcoins/daten/lib/supabase';
import { loadFriends, type FriendLists } from './remote';
import { toJpeg } from './remote/write';
import { localeTag, t } from '@kiezcoins/sprache/texts';
import type { User } from './types';
import { stripVideoMetadata } from '../lib/videoMetadata';

export type ChatMessage = {
  id: string;
  senderId: string;
  recipientId: string;
  body: string;
  createdAt: string;
  readAt?: string;
  /** Geschickter Post (Migration 20261129000100): im Chat als Karte, `body` ist dann die freiwillige Notiz */
  challengeId?: string;
  /** Bild oder Datei (Migration 20261221000200): liegt im privaten Speicher `chat-anhaenge`, verschwindet mit der Nachricht */
  attachment?: ChatAttachment;
};

export type ChatAttachment = { path: string; name: string; type: string; size: number };

export type Conversation = {
  friend: User;
  last?: ChatMessage;
  unread: number;
};

type MessageRow = {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
  challenge_id?: string | null;
  attachment_path?: string | null;
  attachment_name?: string | null;
  attachment_type?: string | null;
  attachment_size?: number | null;
};

/**
 * Spalten einer Nachricht. `*` statt einer Liste (2026-11-29): `challenge_id` kommt erst mit Migration
 * 20261129000100. So lädt der Chat auch, solange sie noch nicht ausgeführt ist.
 */
const MESSAGE_COLUMNS = '*';

const toMessage = (r: MessageRow): ChatMessage => ({
  id: r.id,
  senderId: r.sender_id,
  recipientId: r.recipient_id,
  body: r.body,
  createdAt: r.created_at,
  readAt: r.read_at ?? undefined,
  challengeId: r.challenge_id ?? undefined,
  attachment: r.attachment_path
    ? { path: r.attachment_path, name: r.attachment_name ?? '', type: r.attachment_type ?? '', size: r.attachment_size ?? 0 }
    : undefined,
});

// ---------------------------------------------------------------------------
// Ungelesen: eine Zahl für die ganze App (Punkt an der Sprechblase in der Tab-Leiste)
// ---------------------------------------------------------------------------

let unread = 0;
const listeners = new Set<() => void>();
function setUnread(n: number) {
  if (n === unread) return;
  unread = n;
  listeners.forEach((l) => l());
}
export function useUnreadMessages(): number {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => unread,
  );
}

// Offene Freundschaftsanfragen an mich: ebenfalls Punkt am Briefumschlag (Daria, 08.11.2026)
let requests = 0;
export function setFriendRequests(n: number) {
  if (n === requests) return;
  requests = n;
  listeners.forEach((l) => l());
}
export function useFriendRequests(): number {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => requests,
  );
}

// ---------------------------------------------------------------------------
// Beispieldaten für den Demo-Modus: Nachrichten nur im Speicher
// ---------------------------------------------------------------------------

const demo: ChatMessage[] = [];
let demoSeeded = false;
function seedDemo(me: string, friends: User[]) {
  if (demoSeeded || !friends.length) return;
  demoSeeded = true;
  const now = Date.now();
  const at = (min: number) => new Date(now - min * 60_000).toISOString();
  const [a, b] = friends;
  demo.push(
    { id: 'd1', senderId: a.id, recipientId: me, body: 'Hast Du morgen kurz Zeit für das Igelhaus?', createdAt: at(180), readAt: at(170) },
    { id: 'd2', senderId: me, recipientId: a.id, body: 'Klar, ab 10 Uhr. Ich bring Handschuhe mit.', createdAt: at(165), readAt: at(160) },
    { id: 'd3', senderId: a.id, recipientId: me, body: 'Super, bis dann!', createdAt: at(12) },
  );
  if (b) demo.push({ id: 'd4', senderId: b.id, recipientId: me, body: 'Danke fürs Gießen 🌱', createdAt: at(60 * 26), readAt: at(60 * 25) });
}

// ---------------------------------------------------------------------------
// Laden und Schreiben
// ---------------------------------------------------------------------------

/**
 * Freund:innen mit letzter Nachricht, neueste Unterhaltung zuerst. Dazu die offenen Anfragen.
 * null bei einem Fehler.
 */
export async function loadConversations(
  meId: string,
  live: boolean,
  demoFriends: User[] = [],
): Promise<{ conversations: Conversation[]; lists: FriendLists } | null> {
  let lists: FriendLists | null;
  let messages: ChatMessage[];
  if (live) {
    lists = await loadFriends(meId);
    if (!lists) return null;
    const { data, error } = await supabase
      .from('messages')
      .select(MESSAGE_COLUMNS)
      .order('created_at', { ascending: false })
      .limit(500);
    messages = error ? [] : ((data ?? []) as MessageRow[]).map(toMessage);
  } else {
    seedDemo(meId, demoFriends);
    lists = { friends: demoFriends, incoming: [], outgoing: [] };
    messages = [...demo].sort((x, y) => y.createdAt.localeCompare(x.createdAt));
  }
  const other = (m: ChatMessage) => (m.senderId === meId ? m.recipientId : m.senderId);
  const conversations = lists.friends.map((friend) => {
    const mine = messages.filter((m) => other(m) === friend.id);
    return {
      friend,
      last: mine[0],
      unread: mine.filter((m) => m.recipientId === meId && !m.readAt).length,
    };
  });
  conversations.sort((x, y) => (y.last?.createdAt ?? '').localeCompare(x.last?.createdAt ?? ''));
  setUnread(conversations.reduce((n, c) => n + c.unread, 0));
  setFriendRequests(lists.incoming.length);
  return { conversations, lists };
}

/** Verlauf mit einer Person, älteste zuerst */
export async function loadThread(meId: string, otherId: string, live: boolean): Promise<ChatMessage[]> {
  if (!live) {
    return demo
      .filter((m) => (m.senderId === meId && m.recipientId === otherId) || (m.senderId === otherId && m.recipientId === meId))
      .sort((x, y) => x.createdAt.localeCompare(y.createdAt));
  }
  const { data, error } = await supabase
    .from('messages')
    .select(MESSAGE_COLUMNS)
    .or(`and(sender_id.eq.${meId},recipient_id.eq.${otherId}),and(sender_id.eq.${otherId},recipient_id.eq.${meId})`)
    .order('created_at', { ascending: true })
    .limit(500);
  if (error) throw error;
  return ((data ?? []) as MessageRow[]).map(toMessage);
}

/** Nachricht schreiben. Mit `challengeId` geht ein Post mit, `body` ist dann eine freiwillige Notiz. */
export async function sendMessage(
  meId: string,
  otherId: string,
  body: string,
  live: boolean,
  challengeId?: string,
  attachment?: ChatAttachment,
): Promise<ChatMessage> {
  const text = body.trim();
  if (!live) {
    const m = { id: `d${Date.now()}-${otherId}`, senderId: meId, recipientId: otherId, body: text, createdAt: new Date().toISOString(), challengeId, attachment };
    demo.push(m);
    return m;
  }
  const row: Record<string, unknown> = { recipient_id: otherId, body: text };
  if (challengeId) row.challenge_id = challengeId;
  if (attachment) {
    row.attachment_path = attachment.path;
    row.attachment_name = attachment.name.slice(0, 200);
    row.attachment_type = attachment.type;
    row.attachment_size = attachment.size;
  }
  const { data, error } = await supabase.from('messages').insert(row).select(MESSAGE_COLUMNS).single();
  if (error) throw error;
  return toMessage(data as MessageRow);
}

/**
 * Freund:innen zum Senden eines Posts (Teilen-Dialog), zuletzt angeschriebene zuerst. Leer, wenn es keine gibt
 * oder das Laden scheitert: Dann fehlt die Reihe im Dialog einfach.
 */
export async function loadShareFriends(meId: string, live: boolean, demoFriends: User[] = []): Promise<User[]> {
  try {
    const result = await loadConversations(meId, live, demoFriends);
    return result ? result.conversations.map((c) => c.friend) : [];
  } catch {
    return [];
  }
}

/** Alles von dieser Person als gelesen markieren */
export async function markRead(meId: string, otherId: string, live: boolean) {
  const now = new Date().toISOString();
  if (!live) {
    demo.forEach((m) => {
      if (m.senderId === otherId && m.recipientId === meId && !m.readAt) m.readAt = now;
    });
  } else {
    await supabase.from('messages').update({ read_at: now }).eq('sender_id', otherId).eq('recipient_id', meId).is('read_at', null);
  }
}

/** Ungelesene und offene Freundschaftsanfragen neu zählen (Punkt am Briefumschlag) */
export async function refreshUnread(meId: string, live: boolean) {
  if (!live) {
    setUnread(demo.filter((m) => m.recipientId === meId && !m.readAt).length);
    return;
  }
  const [messages, asks] = await Promise.all([
    supabase.from('messages').select('id', { count: 'exact', head: true }).eq('recipient_id', meId).is('read_at', null),
    supabase.from('friendships').select('requester_id', { count: 'exact', head: true }).eq('addressee_id', meId).eq('status', 'pending'),
  ]);
  if (!messages.error) setUnread(messages.count ?? 0);
  if (!asks.error) setFriendRequests(asks.count ?? 0);
}

/**
 * Zeichen für Ungelesenes aktuell halten, wo auch immer man in der App ist (Tab-Leiste am Handy, Seitenleiste am
 * Desktop): beim Start zählen und bei jeder neuen Nachricht neu zählen. Vorher kam eine neue Nachricht nur an, solange
 * Chatliste oder Unterhaltung offen waren, und am Desktop wurde gar nicht gezählt (Maria Arkadieff, 2026-12-23: die
 * Lampe „geht sehr unter“).
 */
export function useUnreadLive(meId: string | null | undefined, live: boolean) {
  useEffect(() => {
    if (!meId) return;
    refreshUnread(meId, live).catch(() => {});
    if (!live) return;
    return subscribeMessages(meId, () => void refreshUnread(meId, live).catch(() => {}), 'zaehler');
  }, [meId, live]);
}

/** Zähler für eindeutige Kanalnamen, siehe subscribeMessages */
let channelCount = 0;

/** Neue Nachrichten an mich oder von mir in Echtzeit. Gibt die Abmeldung zurück. */
export function subscribeMessages(meId: string, onMessage: (m: ChatMessage) => void, name = 'liste'): () => void {
  // Jede Anmeldung bekommt einen eigenen Kanal. Supabase gibt bei gleichem Namen den
  // alten Kanal zurück, solange dessen Abmeldung noch läuft, und `.on()` auf einem
  // schon verbundenen Kanal wirft einen Fehler, der die ganze Web-App abstürzen lässt.
  channelCount += 1;
  const channel = supabase
    .channel(`messages-${meId}-${name}-${channelCount}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
      const m = toMessage(payload.new as MessageRow);
      if (m.recipientId !== meId && m.senderId !== meId) return;
      if (m.recipientId === meId) setUnread(unread + 1);
      onMessage(m);
    })
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

// ---------------------------------------------------------------------------
// Anhänge (Migration 20261221000200): Bilder und Dateien im privaten Speicher `chat-anhaenge`
// ---------------------------------------------------------------------------

export const CHAT_FILE_BUCKET = 'chat-anhaenge';
/** Größte Datei, wie `file_size_limit` des Speichers */
export const CHAT_FILE_MAX_BYTES = 20 * 1024 * 1024;

/** Gewählte, noch nicht gesendete Datei. `uri` zeigt auf das Gerät (file://) oder in den Browser (blob:). */
export type PickedFile = { uri: string; name: string; type: string; size?: number };

/**
 * Lädt einen Anhang in den eigenen Ordner. Fotos werden wie im Feed zu JPEG mit höchstens 2048 px (`toJpeg`), Videos
 * verlieren ihre eingebetteten Angaben, andere Dateien gehen unverändert hoch. Gibt die Angaben für die Nachricht zurück.
 */
export async function uploadChatFile(meId: string, file: PickedFile): Promise<ChatAttachment> {
  const image = file.type.startsWith('image/') && !file.type.includes('gif') && !file.type.includes('svg');
  const uri = image ? await toJpeg(file.uri) : file.uri;
  const body = await (await fetch(uri)).arrayBuffer();
  // Videos ohne Ort, Gerät und Aufnahmezeit, wie Fotos (`toJpeg`)
  if (file.type.startsWith('video/')) stripVideoMetadata(body);
  if (body.byteLength > CHAT_FILE_MAX_BYTES) throw new Error(t('Die Datei ist größer als 20 MB.'));
  const type = image ? 'image/jpeg' : file.type || 'application/octet-stream';
  const ext = image ? 'jpg' : (file.name.match(/\.([a-z0-9]{1,8})$/i)?.[1] ?? 'bin').toLowerCase();
  const path = `${meId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from(CHAT_FILE_BUCKET).upload(path, body, { contentType: type, upsert: false });
  if (error) throw error;
  const name = image ? file.name.replace(/\.[^.]+$/, '') + '.jpg' : file.name;
  return { path, name, type, size: body.byteLength };
}

/** Link zu einem Anhang, eine Stunde gültig. Mit `download` lädt der Browser die Datei unter ihrem Namen herunter. */
export async function chatFileLink(a: ChatAttachment, download = false): Promise<string | null> {
  const { data } = await supabase.storage
    .from(CHAT_FILE_BUCKET)
    .createSignedUrl(a.path, 60 * 60, download ? { download: a.name || true } : undefined);
  return data?.signedUrl ?? null;
}

/** Größe lesbar: „840 KB“, „3,2 MB“ */
export function fileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toLocaleString(localeTag(), { maximumFractionDigits: 1 })} MB`;
}

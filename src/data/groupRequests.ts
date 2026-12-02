import { supabase } from '../lib/supabase';
import { errorText } from './remote';

/**
 * „Beitritt anfragen“ (Daria, 02.12.2026: „unbedingt notwendig“, Migration 20261202000600). Gruppen mit „Etwas
 * exklusiver“ sind auffindbar; wer nicht dabei ist, sieht Name, Motto und Zahl der Mitglieder und fragt an. Die
 * Gründer:in nimmt an oder lehnt ab. Konspirative Gruppen sieht von außen niemand.
 */

/** Was Nicht-Mitglieder sehen; `member`, wenn man schon dabei ist */
export type PublicGroup = { id: string; member: true } | { id: string; member?: false; name: string; motto?: string; members: number; requested: boolean };

export type JoinRequest = { userId: string; handle: string; createdAt: string };

/** Ohne Migration den Grund nennen statt „noch einmal versuchen“ (Daria, 02.12.2026) */
function fail(error: { code?: string; message: string }, fn: string): never {
  if (error.code === 'PGRST202' || new RegExp(fn).test(error.message)) {
    throw new Error('Anfragen für Gruppen sind in der Datenbank noch nicht eingerichtet (Migration 20261202000600). Das liegt bei uns, nicht an Dir.');
  }
  throw new Error(errorText(error));
}

/** null: gibt es nicht, ist konspirativ oder die Migration fehlt */
export async function loadPublicGroup(groupId: string): Promise<PublicGroup | null> {
  const { data, error } = await supabase.rpc('public_group', { p_group: groupId });
  if (error || !data) return null;
  const d = data as { id: string; member?: boolean; name?: string; motto?: string | null; members?: number; requested?: boolean };
  if (d.member) return { id: d.id, member: true };
  return { id: d.id, name: d.name ?? '', motto: d.motto || undefined, members: d.members ?? 0, requested: !!d.requested };
}

export async function requestJoin(groupId: string): Promise<void> {
  const { error } = await supabase.rpc('request_group_join', { p_group: groupId });
  if (error) fail(error, 'request_group_join');
}

/**
 * Anfrage an eine Gruppe, die konspirativ ist oder die es nicht mehr gibt (Daria, 02.12.2026, Migration
 * 20261202000700). Die Datenbank antwortet immer gleich und verrät nicht, ob es die Gruppe gibt.
 */
export async function requestJoinBlind(groupId: string): Promise<void> {
  const { error } = await supabase.rpc('request_group_join_blind', { p_group: groupId });
  if (error) fail(error, 'request_group_join_blind');
}

export async function withdrawJoin(groupId: string): Promise<void> {
  const { error } = await supabase.rpc('withdraw_group_join', { p_group: groupId });
  if (error) fail(error, 'withdraw_group_join');
}

/** Offene Anfragen, nur für die Gründer:in; leer, solange die Migration fehlt */
export async function loadJoinRequests(groupId: string): Promise<JoinRequest[]> {
  const { data, error } = await supabase.rpc('group_join_requests_of', { p_group: groupId });
  if (error || !data) return [];
  return (data as { user_id: string; handle: string; created_at: string }[]).map((r) => ({ userId: r.user_id, handle: r.handle, createdAt: r.created_at }));
}

export async function answerJoin(groupId: string, userId: string, accept: boolean): Promise<void> {
  const { error } = await supabase.rpc('answer_group_join', { p_group: groupId, p_user: userId, p_accept: accept });
  if (error) fail(error, 'answer_group_join');
}

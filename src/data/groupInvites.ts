import { supabase } from '../lib/supabase';
import { photoUrl } from './remote';
import type { ImageSource } from './types';

/**
 * Team-Einladung (Daria, 2026-12-01, Migration 20261201000400): Die Gründer:in lädt Freund:innen unter „Wer darf
 * posten?“ in die Gruppe des Schaufensters ein. Die Eingeladenen nehmen unter „Deine Gruppen“ an und dürfen dann gleich
 * posten. Fehlt die Migration noch, liefern die Lesefunktionen leere Listen und die App zeigt nichts davon.
 */
export type GroupInvite = {
  groupId: string;
  /** Name des Schaufensters, sonst der Gruppe */
  label: string;
  logo?: ImageSource;
  showcaseId?: string;
  invitedBy: string;
  /** Deckname oder Name der einladenden Person */
  invitedByName: string;
};

type InviteRow = { group_id: string; label: string; logo_path: string | null; showcase_id: string | null; invited_by: string; invited_by_name: string | null };

/** Offene Einladungen an mich; leer bei einem Fehler */
export async function myGroupInvites(): Promise<GroupInvite[]> {
  const { data, error } = await supabase.rpc('my_group_invites');
  if (error) return [];
  return ((data ?? []) as InviteRow[]).map((r) => ({
    groupId: r.group_id,
    label: r.label,
    logo: photoUrl(r.logo_path),
    showcaseId: r.showcase_id ?? undefined,
    invitedBy: r.invited_by,
    invitedByName: r.invited_by_name ?? '',
  }));
}

/** Wen die Gründer:in in diese Gruppe eingeladen hat; `null` solange die Migration fehlt */
export async function pendingGroupInvites(groupId: string): Promise<string[] | null> {
  const { data, error } = await supabase.from('group_invites').select('user_id').eq('group_id', groupId);
  if (error) return null;
  return ((data ?? []) as { user_id: string }[]).map((r) => r.user_id);
}

/** Wirft mit lesbarer Meldung (group_error) */
export async function inviteToGroup(groupId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc('invite_to_group', { p_group_id: groupId, p_user_id: userId });
  if (error) throw new Error(error.message);
}

/** Zurückziehen (Gründer:in) oder Ablehnen (eingeladene Person) */
export async function withdrawGroupInvite(groupId: string, userId: string): Promise<boolean> {
  const { error } = await supabase.rpc('withdraw_group_invite', { p_group_id: groupId, p_user_id: userId });
  return !error;
}

/** Wirft mit lesbarer Meldung, z. B. bei vollen Gruppen */
export async function acceptGroupInvite(groupId: string): Promise<void> {
  const { error } = await supabase.rpc('accept_group_invite', { p_group_id: groupId });
  if (error) throw new Error(error.message);
}

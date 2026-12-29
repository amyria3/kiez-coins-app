import { supabase } from '@kiezcoins/daten/lib/supabase';

import { check } from './mapping';

export async function setLike(challengeId: string, userId: string, liked: boolean) {
  if (liked) {
    const res = await supabase.from('likes').insert({ challenge_id: challengeId });
    // Schon geliked (z. B. auf einem anderen Gerät): Ziel erreicht
    if ((res.error as { code?: string } | null)?.code === '23505') return;
    check(res);
  } else check(await supabase.from('likes').delete().eq('challenge_id', challengeId).eq('user_id', userId));
}

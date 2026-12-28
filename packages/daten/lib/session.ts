import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';

import { supabase } from './supabase';

/**
 * Angemeldete Sitzung für Apps ohne eigenen Speicher (Kalender). KiezCoins hat dafür `useAuth` (src/data/auth.tsx),
 * das zusätzlich Profil und Feed lädt. Dieselbe Sitzung mit demselben Token behält ihr Objekt, damit Effekte, die an
 * ihr hängen, beim Zurückwechseln in den Tab nicht neu laufen.
 */
export function useSession(): { loading: boolean; session: Session | null } {
  const [state, setState] = useState<{ loading: boolean; session: Session | null }>({ loading: true, session: null });
  useEffect(() => {
    let live = true;
    supabase.auth.getSession().then(({ data }) => live && setState({ loading: false, session: data.session }));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setState((prev) => ({
        loading: false,
        session: prev.session && next && prev.session.user.id === next.user.id && prev.session.access_token === next.access_token ? prev.session : next,
      }));
    });
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  }, []);
  return state;
}

export const signOut = () => supabase.auth.signOut();

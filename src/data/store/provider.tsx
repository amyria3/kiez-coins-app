import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import { Alert } from 'react-native';
import { inOwnOrder } from '../groupOrder';
import { attachRoutinePost } from '@kiezcoins/daten/data/reminders';
import { offlineReady, useOfflineSynced } from '@kiezcoins/daten/lib/offline';
import { attachShowcasePost, clearShowcasePost, peekShowcasePost } from '../showcase';

import * as remote from '../remote';
import { sampleProfile } from '../sample';
import { clearStartCache, saveCachedFeed } from '../startCache';
import { setGender, t } from '@kiezcoins/sprache/texts';
import { type Challenge, type Group, type GroupVisibility, type User } from '../types';
import { MAX_SHEETS, createInParts, laterPart } from '../textParts';
import { Action, emptyLive, persist, reducer, State } from './reducer';

type Store = Omit<State, 'groups'> & {
  /** Alle Gruppen, in denen man Mitglied ist, auch die eines Schaufensters ohne weiteres Mitglied (Daria, 2026-12-01) */
  groups: Group[];
  /** Dieselben Gruppen wie `groups`; bleibt für Schaufenster- und Gruppenseiten */
  allGroups: Group[];
  /** Ergebnis: true, wenn die Änderung gespeichert ist (Demo: sofort), false bei Fehler */
  dispatch: (action: Action) => Promise<boolean>;
  /** Alles aus Supabase neu laden (live). */
  load: (userId: string) => Promise<void>;
  /** Neue Challenge anlegen. Gibt die ID zurück oder wirft mit einer lesbaren Meldung. */
  createChallenge: (draft: remote.NewChallenge) => Promise<string>;
  /** Entwurf anlegen (ohne id) oder aktualisieren. Gibt den Entwurf zurück oder wirft mit einer lesbaren Meldung. */
  saveDraft: (id: string | undefined, draft: remote.DraftInput) => Promise<Challenge>;
  /** Entwurf speichern und veröffentlichen. Wirft mit einer lesbaren Meldung. */
  publishDraft: (id: string, draft: remote.DraftInput, deadline: string) => Promise<string>;
  /** Gruppen: gründen, beitreten, verlassen, Mitglied entfernen, Rolle übertragen, Rangliste schalten, Aufgabe erstellen. Werfen lesbar. */
  groupApi: GroupApi;
  /** Blockierung aufheben. Live: lädt danach alles neu, damit die Inhalte der Person zurückkommen. */
  unblock: (userId: string) => Promise<void>;
  /** Vorher-Nachher: Entwurf anlegen, Timer starten, ändern, posten. Werfen lesbar. */
  beforeAfter: BeforeAfterApi;
  /**
   * Rätsel lösen (Daria, 10.12.2026). Richtig: Der Post wird mit Foto und Text neu geladen. Wirft lesbar. In der Demo
   * gibt es keine Rätsel aus der Datenbank, dort ist nichts richtig.
   */
  solveRiddle: (id: string, guess: string) => Promise<remote.RiddleResult>;
};

type BeforeAfterApi = {
  /** Gibt die id des Entwurfs zurück */
  start: (input: remote.NewBeforeAfter) => Promise<string>;
  startTimer: (id: string) => Promise<void>;
  /** Timer stoppen: Die Challenge ist wieder ein Entwurf, der noch nicht gestartet ist. */
  stopTimer: (id: string) => Promise<void>;
  update: (id: string, edit: remote.BeforeAfterEdit) => Promise<void>;
  /** Speichert `edit` (falls übergeben) und postet */
  finish: (id: string, edit?: remote.BeforeAfterEdit) => Promise<void>;
};

/** Post aus einem Schaufenster: gleich unter dessen Namen zeigen, attachShowcasePost ordnet ihn danach zu */
const withShowcase = (challenge: Challenge): Challenge => {
  const target = peekShowcasePost();
  return target ? { ...challenge, showcase: { id: target.id, name: target.name, groupId: target.inGroup ? target.groupId : undefined } } : challenge;
};

/** Text des fertigen Beitrags, wie ihn die Datenbank beim Posten zusammensetzt */
export function beforeAfterBody(c: Pick<Challenge, 'beforeText' | 'afterText' | 'imageAfter'>): string {
  const lines = [`#vorher${c.beforeText ? ` ${c.beforeText}` : ''}`];
  if (c.imageAfter || c.afterText) lines.push(`#nachher${c.afterText ? ` ${c.afterText}` : ''}`);
  return lines.join('\n').slice(0, 500);
}

type GroupApi = {
  /** `forShowcase`: Gruppe eines neuen Schaufensters (Migration 20261129000400), ohne Grenze von 10 Gruppen */
  create: (name: string, options?: { forShowcase?: boolean }) => Promise<string>;
  join: (code: string) => Promise<string>;
  leave: (groupId: string) => Promise<void>;
  removeMember: (groupId: string, userId: string) => Promise<void>;
  transferFounder: (groupId: string, userId: string) => Promise<void>;
  /** Rangliste ein- oder ausschalten (nur Gründerin) */
  setLeaderboard: (groupId: string, show: boolean) => Promise<void>;
  setMotto: (groupId: string, motto: string) => Promise<void>;
  setName: (groupId: string, name: string) => Promise<void>;
  /** Schaufenster der Gruppe an oder aus (nur Gründerin), aus = offline, nichts wird gelöscht */
  setShowcaseOn: (groupId: string, on: boolean) => Promise<void>;
  /** Stufe der Gruppe (nur Gründerin): „Konspirativ“ oder „Etwas exklusiver“ */
  setVisibility: (groupId: string, visibility: GroupVisibility) => Promise<void>;
  /** Gemeinsamer Kalender an oder aus und wer eintragen darf (nur Gründerin, Maria 2026-12-28) */
  setCalendar: (groupId: string, on: boolean, editors?: 'founder' | 'group') => Promise<void>;
  /** Eigene Reihenfolge der Gruppen, ids von oben nach unten; gilt nur für die Person selbst */
  setOrder: (ids: string[]) => Promise<void>;
  createTask: (task: remote.NewGroupTask) => Promise<string>;
};

/** Beispielcode für Demo-Gruppen */
const demoCode = () =>
  Array.from({ length: 6 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');

const StoreContext = createContext<Store | null>(null);

/** Aktionen, die keine Feed-Daten ändern oder selbst frische Daten bringen. Alle anderen zählen als Änderung. */
const PASSIVE_ACTIONS = new Set<Action['type']>(['loaded', 'setFeedState', 'challengeLoaded', 'updateProfile', 'setCurrentUser', 'useSampleData']);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, rawDispatch] = useReducer(reducer, sampleProfile, emptyLive);
  /** Zählt Änderungen an Feed-Daten. Ein laufendes Laden erkennt daran, dass sein Stand inzwischen veraltet ist. */
  const changes = useRef(0);
  /** Steigt beim Abmelden. Ergebnisse, die davor begonnen haben, gelten nicht mehr (auch nicht für den Startspeicher). */
  const generation = useRef(0);
  const localDispatch = useCallback((action: Action) => {
    if (action.type === 'signOut' || action.type === 'deleteAccount') generation.current += 1;
    else if (!PASSIVE_ACTIONS.has(action.type)) changes.current += 1;
    rawDispatch(action);
  }, []);
  const stateRef = useRef(state);
  stateRef.current = state;
  // Geschlecht aus dem Profil steuert die Texte an Dich (packages/sprache/texts.ts)
  const profileGender = state.profile.gender;
  useEffect(() => {
    if (profileGender) setGender(profileGender);
  }, [profileGender]);
  /** Warteschlange, damit z. B. „Erledigt melden“ vor „Zahlungsdaten freigeben“ ankommt. */
  const queue = useRef<Promise<void>>(Promise.resolve());

  // Veraltete Ergebnisse verwerfen (Prüfung 12.11.2026): Ein Laden, das länger dauert als ein neueres, das über ein
  // Abmelden hinweg läuft oder während dessen etwas geändert wurde (Herz, Blockieren, neuer Post), würde sonst einen
  // älteren Stand über den neueren legen. Im letzten Fall lädt die App nach, sobald die Änderungen gespeichert sind.
  const loadSeq = useRef(0);
  const loadRef = useRef<(userId: string) => Promise<void>>(async () => {});
  const load = useCallback(async (userId: string) => {
    const mine = ++loadSeq.current;
    const gen = generation.current;
    const changesBefore = changes.current;
    const current = () => mine === loadSeq.current && gen === generation.current;
    try {
      const data = await remote.loadLiveData(userId);
      if (!current()) return;
      if (changes.current !== changesBefore) {
        void queue.current.then(() => (current() ? loadRef.current(userId) : undefined));
        return;
      }
      localDispatch({ type: 'loaded', userId, data });
      saveCachedFeed(userId, data);
    } catch (error) {
      if (!current()) return;
      const offline = /fetch|network/i.test((error as Error)?.message ?? '');
      localDispatch({ type: 'setFeedState', feedState: offline ? 'offline' : 'error', error: offline ? undefined : remote.errorDetail(error) });
    }
  }, [localDispatch]);
  loadRef.current = load;

  // Wartende Fotos zeigen, sobald der Gerätespeicher gelesen ist (localPhotos.ts)
  useEffect(() => {
    if (state.mode !== 'live' || !state.currentUserId) return;
    let live = true;
    void offlineReady(state.currentUserId).then(() => live && localDispatch({ type: 'localPhotos' }));
    return () => {
      live = false;
    };
  }, [state.mode, state.currentUserId, localDispatch]);

  // Eigene Änderungen gleich in den Startspeicher (data/startCache.ts): Ohne Netz zeigt die App nach einem Neustart
  // sonst den Stand von vor dem Herz oder Kommentar, obwohl beides schon wartet (Probe 29.12.2026)
  useEffect(() => {
    const { mode, currentUserId, feedState } = state;
    if (mode !== 'live' || !currentUserId || (feedState !== 'filled' && feedState !== 'offline')) return;
    const timer = setTimeout(() => {
      void saveCachedFeed(currentUserId, {
        users: state.users,
        challenges: state.challenges,
        canOfferBounties: state.canOfferBounties,
        groups: state.groups,
        blockedIds: state.blockedIds,
      });
    }, 1000);
    return () => clearTimeout(timer);
  }, [state]);

  // Ohne Netz Eingetragenes ist angekommen (packages/daten/lib/offline): Feed neu, dann kommen auch die Fotos vom Server
  useOfflineSynced(
    useCallback(() => {
      const s = stateRef.current;
      if (s.mode === 'live' && s.currentUserId) void loadRef.current(s.currentUserId);
    }, []),
  );

  /**
   * Einen Beitrag im Hintergrund frisch laden (2026-11-30, „Knopf hängt“): Ist eine Änderung gespeichert, zeigt die App
   * sie gleich, der Knopf ist fertig und Likes, Namen und Bildadressen kommen kurz danach nach. Pro Beitrag zählt nur
   * das zuletzt begonnene Laden, damit ein älteres Ergebnis keinen neueren Stand überschreibt.
   */
  const refreshSeq = useRef(new Map<string, number>());
  const refreshChallenge = useCallback(
    async (id: string) => {
      const mine = (refreshSeq.current.get(id) ?? 0) + 1;
      refreshSeq.current.set(id, mine);
      const gen = generation.current;
      const { challenge, users } = await remote.loadChallenge(id, stateRef.current.currentUserId);
      if (gen !== generation.current || refreshSeq.current.get(id) !== mine) return;
      localDispatch({ type: 'challengeLoaded', id, challenge, users });
    },
    [localDispatch],
  );

  const dispatch = useCallback(
    (action: Action) => {
      const before = stateRef.current;
      localDispatch(action);
      if (action.type === 'signOut' || action.type === 'deleteAccount') clearStartCache();
      if (before.mode !== 'live' || !before.currentUserId) return Promise.resolve(true);
      const gen = generation.current;
      const done = queue.current.then(async () => {
        try {
          const changedId = await persist(action, before);
          if (changedId) {
            try {
              const { challenge, users } = await remote.loadChallenge(changedId, before.currentUserId);
              localDispatch({ type: 'challengeLoaded', id: changedId, challenge, users });
            } catch (error) {
              // Gespeichert, nur das Nachladen fehlt (ohne Netz wartet die Änderung, packages/daten/lib/offline):
              // Die App zeigt sie schon, nach dem Nachsenden lädt der Feed neu
              if (!/fetch|network/i.test((error as Error)?.message ?? '')) throw error;
            }
          }
          return true;
        } catch (error) {
          // Inzwischen abgemeldet: nichts mehr anzeigen und nicht die Daten der vorigen Person zurückholen
          if (gen !== generation.current) return false;
          Alert.alert('Hat nicht geklappt', remote.errorText(error));
          await load(before.currentUserId);
          return false;
        }
      });
      queue.current = done.then(() => undefined);
      return done;
    },
    [load, localDispatch],
  );

  /**
   * Raten als öffentlicher Kommentar (Daria, 10.12.2026: „Lösungen einfach als öffentliche Kommentare abschicken“).
   * Erst prüft der Server; ein falscher Versuch steht danach wie jeder Kommentar unter dem Post, ein richtiger nur als
   * „Gelöst!“, damit er das Rätsel für die anderen nicht verrät. Gesperrt (30 Versuche je Stunde): kein Kommentar.
   */
  const solveRiddle = useCallback(
    async (id: string, guess: string): Promise<remote.RiddleResult> => {
      const body = guess.trim();
      if (stateRef.current.mode !== 'live') {
        dispatch({ type: 'addComment', id, body });
        return { solved: false };
      }
      const result = await remote.solveRiddle(id, body);
      if (result.solved) {
        // Fehlt das „Gelöst!“ (etwa ohne Kiez), ist das Rätsel trotzdem gelöst
        await remote.addSolvedComment(id).catch((error) => console.warn('Gelöst-Kommentar fehlt', error?.message));
        await refreshChallenge(id);
      } else if (!result.retryAt) {
        dispatch({ type: 'addComment', id, body });
      }
      return result;
    },
    [dispatch, refreshChallenge],
  );

  const createOneChallenge = useCallback(async (draft: remote.NewChallenge) => {
    // Ein Post fürs Schaufenster ist nie privat (Daria, 2026-12-01: „Privat bedeutet immer MEIN Feed“). Der Feed bietet
    // „Privat“ dann gar nicht an; das hier fängt alle anderen Wege ab.
    if (draft.private && peekShowcasePost()) throw new Error(t('Ein Post für ein Schaufenster kann nicht privat sein.'));
    const s = stateRef.current;
    if (s.mode === 'demo') {
      const challenge: Challenge = {
        id: `challenge-${Date.now()}${draft.series ? `-${draft.series.part}` : ''}`,
        type: draft.type ?? 'individual',
        title: draft.title,
        text: draft.text,
        authorId: s.currentUserId,
        location: draft.location,
        bountyAmount: draft.bountyAmount,
        edensteine: draft.edensteine,
        maxParticipants: draft.participation?.max,
        joinMode: draft.participation?.mode,
        status: 'open',
        image: draft.photo,
        extraImages: draft.extras,
        likedByMe: false,
        comments: [],
        createdAt: new Date().toISOString(),
        deadline: draft.deadline,
        coords: draft.coords,
        private: draft.private,
        localOnly: draft.localOnly,
        photoText: draft.photoText ?? undefined,
        stickers: draft.stickers?.length ? draft.stickers : undefined,
        pages: draft.pages?.length ? remote.cleanPages(draft.pages) : undefined,
        sheetFont: draft.sheetFont,
        series: draft.series,
      };
      localDispatch({ type: 'create', challenge });
      return challenge.id;
    }
    try {
      // Post aus einem Schaufenster: in einem Schritt angelegt (data/showcase.ts, 2026-12-01). Gelöscht wird die
      // Markierung erst nach allen Teilen eines langen Textes (createChallenge).
      const target = peekShowcasePost();
      const challenge = withShowcase(await remote.createChallenge(s.currentUserId, target ? { ...draft, showcaseId: target.id, inGroup: !!target.inGroup } : draft));
      localDispatch({ type: 'create', challenge });
      return challenge.id;
    } catch (error) {
      throw new remote.ShownError(remote.errorText(error));
    }
  }, [localDispatch]);

  // Langer Text: mehrere Posts (data/textParts.ts, 2026-12-01)
  const createChallenge = useCallback(
    async (draft: remote.NewChallenge) => {
      const first = await createInParts(draft.pages, (pages, series) => createOneChallenge({ ...draft, pages, series, ...laterPart(series) }));
      if (stateRef.current.mode !== 'demo') {
        // Alle Teile gehören ins Schaufenster, danach gilt die Markierung nicht mehr (data/showcase.ts)
        clearShowcasePost();
        // Post aus einer Erinnerung: Markierung an Teil 1 (data/reminders.ts)
        void attachRoutinePost(first);
      }
      return first;
    },
    [createOneChallenge],
  );

  const saveDraft = useCallback(async (id: string | undefined, draft: remote.DraftInput) => {
    const s = stateRef.current;
    if (s.mode === 'demo') {
      const existing = s.challenges.find((c) => c.id === id);
      const challenge: Challenge = {
        id: id ?? `draft-${Date.now()}`,
        type: draft.type ?? 'individual',
        title: draft.title.trim(),
        text: draft.text.trim(),
        authorId: s.currentUserId,
        location: draft.location.trim(),
        bountyAmount: draft.bountyAmount,
        edensteine: draft.edensteine,
        maxParticipants: draft.participation?.max ?? existing?.maxParticipants,
        joinMode: draft.participation?.mode ?? existing?.joinMode,
        status: 'draft',
        image: draft.photo ?? existing?.image,
        extraImages: draft.extras ?? existing?.extraImages,
        likedByMe: false,
        comments: [],
        createdAt: existing?.createdAt ?? new Date().toISOString(),
        deadline: '',
        coords: draft.coords ?? existing?.coords,
        private: existing ? existing.private : draft.private,
        groupId: existing ? existing.groupId : draft.groupId,
        photoText: draft.photoText === undefined ? existing?.photoText : (draft.photoText ?? undefined),
        stickers: draft.stickers === undefined ? existing?.stickers : draft.stickers?.length ? draft.stickers : undefined,
        pages: draft.pages?.length ? remote.cleanPages(draft.pages, MAX_SHEETS) : existing?.pages,
        sheetFont: draft.sheetFont ?? existing?.sheetFont,
        series: draft.series ?? existing?.series,
      };
      localDispatch(existing ? { type: 'challengeLoaded', id: challenge.id, challenge, users: [] } : { type: 'create', challenge });
      return challenge;
    }
    try {
      const challenge = await remote.saveDraft(s.currentUserId, id, draft);
      localDispatch(id ? { type: 'challengeLoaded', id, challenge, users: [] } : { type: 'create', challenge });
      return challenge;
    } catch (error) {
      throw new remote.ShownError(remote.errorText(error));
    }
  }, [localDispatch]);

  const publishOneDraft = useCallback(
    async (id: string, draft: remote.DraftInput, deadline: string) => {
      await saveDraft(id, draft);
      const s = stateRef.current;
      if (s.mode === 'demo') {
        const existing = s.challenges.find((c) => c.id === id);
        const challenge: Challenge = {
          id,
          type: draft.type ?? 'individual',
          title: draft.title.trim(),
          text: draft.text.trim(),
          authorId: s.currentUserId,
          location: draft.location.trim(),
          bountyAmount: draft.bountyAmount,
          edensteine: draft.edensteine,
          maxParticipants: draft.participation?.max ?? existing?.maxParticipants,
          joinMode: draft.participation?.mode ?? existing?.joinMode,
          status: 'open',
          image: draft.photo ?? existing?.image,
          extraImages: draft.extras ?? existing?.extraImages,
          likedByMe: false,
          comments: [],
          createdAt: new Date().toISOString(),
          deadline,
          coords: draft.coords ?? existing?.coords,
          private: existing?.private,
          groupId: existing?.groupId,
          photoText: draft.photoText === undefined ? existing?.photoText : (draft.photoText ?? undefined),
          stickers: draft.stickers === undefined ? existing?.stickers : draft.stickers?.length ? draft.stickers : undefined,
          pages: draft.pages?.length ? remote.cleanPages(draft.pages) : existing?.pages,
          sheetFont: draft.sheetFont ?? existing?.sheetFont,
          series: draft.series,
        };
        localDispatch({ type: 'challengeLoaded', id, challenge, users: [] });
        return id;
      }
      try {
        await remote.publishDraft(id, deadline);
      } catch (error) {
        throw new remote.ShownError(remote.errorText(error));
      }
      // Veröffentlicht ist er jetzt. Gleich so zeigen, die Einzelheiten lädt die App im Hintergrund (2026-11-30).
      const saved = stateRef.current.challenges.find((c) => c.id === id);
      if (saved) localDispatch({ type: 'challengeLoaded', id, challenge: { ...saved, status: 'open', deadline, createdAt: new Date().toISOString() }, users: [] });
      void refreshChallenge(id).catch(() => undefined);
      return id;
    },
    [saveDraft, localDispatch, refreshChallenge],
  );

  /**
   * Entwurf veröffentlichen. Ein langer Text (über 10 Blätter) wird zu mehreren Posts (data/textParts.ts, 2026-12-01):
   * Die Teile ab 2 entstehen als neue Entwürfe in derselben Gruppe und demselben Publikum, der Entwurf selbst wird Teil 1.
   */
  const publishDraft = useCallback(
    (id: string, draft: remote.DraftInput, deadline: string) => {
      const existing = stateRef.current.challenges.find((c) => c.id === id);
      return createInParts(draft.type === 'photo' ? draft.pages : undefined, async (pages, series) => {
        if (!series || series.part === 1) return publishOneDraft(id, { ...draft, ...(pages ? { pages } : {}), series }, deadline);
        const part = await saveDraft(undefined, {
          ...draft,
          ...laterPart(series),
          pages,
          series,
          groupId: existing?.groupId,
          private: existing?.private,
          imagePath: undefined,
          photo: undefined,
        });
        return publishOneDraft(part.id, { ...draft, ...laterPart(series), pages, series, imagePath: undefined, photo: undefined }, deadline);
      });
    },
    [saveDraft, publishOneDraft],
  );

  const groupApi = useMemo<GroupApi>(() => {
    const setGroups = (change: (groups: Group[]) => Group[]) =>
      localDispatch({ type: 'setGroups', groups: change(stateRef.current.groups) });
    // Live: Funktion in Supabase, danach alles neu laden. Demo: nur lokal.
    const live = async <T,>(run: () => Promise<T>): Promise<T> => {
      try {
        const result = await run();
        await load(stateRef.current.currentUserId);
        return result;
      } catch (error) {
        throw new remote.ShownError(remote.errorText(error));
      }
    };
    /**
     * Live, wenn die Seite schon weiß, wie es danach aussieht (2026-11-30, „Knopf hängt“): `change` zeigt die Änderung,
     * das Neuladen läuft im Hintergrund. `first`: sofort zeigen und bei einem Fehler zurücknehmen (Schalter, Motto);
     * sonst erst, wenn die Datenbank es bestätigt hat (Verlassen, Entfernen, Rolle übertragen).
     */
    const liveShown = async (run: () => Promise<void>, change: (groups: Group[]) => Group[], first = false) => {
      const before = stateRef.current.groups;
      if (first) setGroups(change);
      try {
        await run();
      } catch (error) {
        if (first) setGroups(() => before);
        throw new remote.ShownError(remote.errorText(error));
      }
      if (!first) setGroups(change);
      void load(stateRef.current.currentUserId);
    };
    const isDemo = () => stateRef.current.mode === 'demo';
    const me = () => stateRef.current.currentUserId;
    return {
      create: async (name, options) => {
        if (!isDemo()) return live(() => remote.groupActions.create(name, options));
        const group: Group = {
          id: `group-${Date.now()}`,
          name: name.trim(),
          founderId: me(),
          inviteCode: demoCode(),
          showLeaderboard: true,
          forShowcase: options?.forShowcase || undefined,
          createdAt: new Date().toISOString(),
          members: [{ userId: me(), role: 'founder', joinedAt: new Date().toISOString() }],
        };
        setGroups((groups) => [...groups, group]);
        return group.id;
      },
      join: async (code) => {
        if (!isDemo()) return live(() => remote.groupActions.join(code));
        const group = stateRef.current.groups.find((g) => g.inviteCode === code.trim().toUpperCase());
        if (!group) throw new Error('Diesen Passcode gibt es nicht. Prüfe ihn noch einmal.');
        return group.id;
      },
      leave: async (groupId) => {
        const change = (groups: Group[]) => groups.filter((g) => g.id !== groupId);
        if (!isDemo()) return liveShown(() => remote.groupActions.leave(groupId), change);
        setGroups(change);
      },
      removeMember: async (groupId, userId) => {
        const change = (groups: Group[]) =>
          groups.map((g) => (g.id === groupId ? { ...g, members: g.members.filter((m) => m.userId !== userId) } : g));
        if (!isDemo()) return liveShown(() => remote.groupActions.removeMember(groupId, userId), change);
        setGroups(change);
      },
      transferFounder: async (groupId, userId) => {
        const change = (groups: Group[]) =>
          groups.map((g) =>
            g.id === groupId
              ? {
                  ...g,
                  founderId: userId,
                  members: g.members.map((m) => ({ ...m, role: m.userId === userId ? ('founder' as const) : ('member' as const) })),
                }
              : g,
          );
        if (!isDemo()) return liveShown(() => remote.groupActions.transferFounder(groupId, userId), change);
        setGroups(change);
      },
      setLeaderboard: async (groupId, show) => {
        const change = (groups: Group[]) => groups.map((g) => (g.id === groupId ? { ...g, showLeaderboard: show } : g));
        if (!isDemo()) return liveShown(() => remote.groupActions.setLeaderboard(groupId, show), change, true);
        setGroups(change);
      },
      setMotto: async (groupId, motto) => {
        const change = (groups: Group[]) => groups.map((g) => (g.id === groupId ? { ...g, motto: motto.trim() || undefined } : g));
        if (!isDemo()) return liveShown(() => remote.groupActions.setMotto(groupId, motto), change, true);
        setGroups(change);
      },
      setName: async (groupId, name) => {
        const change = (groups: Group[]) => groups.map((g) => (g.id === groupId ? { ...g, name: name.trim() } : g));
        if (!isDemo()) return liveShown(() => remote.groupActions.setName(groupId, name), change, true);
        setGroups(change);
      },
      setShowcaseOn: async (groupId, on) => {
        const change = (groups: Group[]) => groups.map((g) => (g.id === groupId ? { ...g, showcaseOn: on, showcaseOffAt: on ? undefined : (g.showcaseOffAt ?? new Date().toISOString()) } : g));
        if (!isDemo()) return liveShown(() => remote.groupActions.setShowcaseOn(groupId, on), change, true);
        setGroups(change);
      },
      setVisibility: async (groupId, visibility) => {
        const change = (groups: Group[]) => groups.map((g) => (g.id === groupId ? { ...g, visibility } : g));
        if (!isDemo()) return liveShown(() => remote.groupActions.setVisibility(groupId, visibility), change, true);
        setGroups(change);
      },
      setCalendar: async (groupId, on, editors) => {
        const change = (groups: Group[]) => groups.map((g) => (g.id === groupId ? { ...g, calendarOn: on, calendarEditors: editors ?? g.calendarEditors } : g));
        if (!isDemo()) return liveShown(() => remote.groupActions.setCalendar(groupId, on, editors), change, true);
        setGroups(change);
      },
      setOrder: async (ids) => {
        const change = (groups: Group[]) => inOwnOrder(groups, new Map(ids.map((id, i) => [id, i])));
        if (!isDemo()) return liveShown(() => remote.groupActions.setOrder(ids), change, true);
        setGroups(change);
      },
      // Langer Text: mehrere Posts in der Gruppe (data/textParts.ts, 2026-12-01)
      createTask: (whole) => createInParts(whole.type === 'photo' ? whole.pages : undefined, async (pages, series) => {
        const task = { ...whole, ...(pages ? { pages } : {}), series, ...laterPart(series) };
        const s = stateRef.current;
        if (!isDemo()) {
          try {
            const challenge = await remote.createGroupTask(s.currentUserId, task);
            localDispatch({ type: 'create', challenge });
            return challenge.id;
          } catch (error) {
            throw new remote.ShownError(remote.errorText(error));
          }
        }
        const challenge: Challenge = {
          id: `task-${Date.now()}${task.series ? `-${task.series.part}` : ''}`,
          type: task.type ?? 'individual',
          groupId: task.groupId,
          edensteine: task.type === 'photo' ? undefined : task.edensteine,
          maxParticipants: task.type === 'photo' ? undefined : task.participation?.max,
          joinMode: task.type === 'photo' ? undefined : task.participation?.mode,
          extraImages: task.type === 'photo' ? task.extras : undefined,
          title: task.title.trim(),
          text: task.text.trim(),
          authorId: s.currentUserId,
          location: task.location?.trim() ?? '',
          coords: task.coords,
          status: 'open',
          image: task.photo,
          pages: task.type === 'photo' && task.pages?.length ? remote.cleanPages(task.pages) : undefined,
          sheetFont: task.sheetFont,
          series: task.series,
          likedByMe: false,
          comments: [],
          createdAt: new Date().toISOString(),
          deadline: task.deadline,
        };
        localDispatch({ type: 'create', challenge });
        return challenge.id;
      }),
    };
  }, [load, localDispatch]);

  const unblock = useCallback(
    async (userId: string) => {
      const s = stateRef.current;
      if (s.mode === 'demo') {
        // Demo: die Beispieldaten kommen zurück
        localDispatch({ type: 'useSampleData' });
        localDispatch({ type: 'setCurrentUser', userId: s.currentUserId });
        return;
      }
      try {
        await remote.unblockUser(userId);
      } catch (error) {
        throw new remote.ShownError(remote.errorText(error));
      }
      await load(s.currentUserId);
    },
    [load, localDispatch],
  );

  const beforeAfter = useMemo<BeforeAfterApi>(() => {
    const isDemo = () => stateRef.current.mode === 'demo';
    const find = (id: string) => stateRef.current.challenges.find((c) => c.id === id);
    const put = (challenge: Challenge) => localDispatch({ type: 'challengeLoaded', id: challenge.id, challenge, users: [] });
    /**
     * Live: Funktion in Supabase. Danach zeigt die App gleich den Stand, den die Datenbank jetzt hat (`local`, wie in der
     * Demo), und lädt den Beitrag im Hintergrund nach (2026-11-30, „Knopf hängt“). Vorher wartete jeder Knopf auch auf das
     * Neuladen. Fehlt der Beitrag lokal, wartet der Knopf wie bisher auf das Laden.
     */
    const live = async (id: string, run: () => Promise<unknown>, local: (c: Challenge) => Challenge) => {
      try {
        await run();
      } catch (error) {
        throw new remote.ShownError(remote.errorText(error));
      }
      const c = find(id);
      if (!c) {
        await refreshChallenge(id).catch((error) => {
          throw new remote.ShownError(remote.errorText(error));
        });
        return;
      }
      put(local(c));
      void refreshChallenge(id).catch(() => undefined);
    };
    const editLocal = (c: Challenge, edit: remote.BeforeAfterEdit): Challenge => ({
      ...c,
      title: edit.title === undefined ? c.title : edit.title.trim().slice(0, 60),
      beforeText: edit.beforeText === undefined ? c.beforeText : edit.beforeText.trim() || undefined,
      afterText: edit.afterText === undefined ? c.afterText : edit.afterText.trim() || undefined,
      imageBefore: edit.beforePhoto ?? c.imageBefore,
      imageAfter: edit.afterPhoto ?? c.imageAfter,
      image: edit.beforePhoto ?? c.imageBefore,
    });
    const startTimerLocal = (c: Challenge): Challenge => {
      if (c.timerStartedAt) return c;
      const start = new Date();
      return { ...c, timerStartedAt: start.toISOString(), ...(c.status === 'open' ? { deadline: new Date(start.getTime() + remote.BEFORE_AFTER_MAX_MS).toISOString() } : null) };
    };
    const stopTimerLocal = (c: Challenge): Challenge => ({
      ...c,
      timerStartedAt: undefined,
      ...(c.status === 'open' ? { deadline: new Date(Math.max(Date.parse(c.createdAt) + 7 * 24 * 3600_000, Date.now())).toISOString() } : null),
    });
    const finishLocal = (found: Challenge, edit?: remote.BeforeAfterEdit): Challenge => {
      const c = edit ? editLocal(found, edit) : found;
      const now = Date.now();
      const end = c.timerStartedAt ? Math.min(now, Date.parse(c.timerStartedAt) + remote.BEFORE_AFTER_MAX_MS) : now;
      return {
        ...c,
        status: 'open',
        title: c.title.trim() || 'Me-Challenge',
        text: beforeAfterBody(c),
        image: c.imageAfter ?? c.imageBefore,
        finishedAt: new Date(end).toISOString(),
        // Offene Me-Challenge behält ihre Zeit, ein alter Entwurf bekommt die des Postens
        createdAt: c.status === 'draft' ? new Date(now).toISOString() : c.createdAt,
        deadline: new Date(now).toISOString(),
      };
    };
    return {
      start: async (input) => {
        const s = stateRef.current;
        if (!isDemo()) {
          let challenge: Challenge;
          try {
            challenge = withShowcase(await remote.startBeforeAfter(s.currentUserId, input));
            // Noch ein Entwurf: Scheitert das Zuordnen, zeigt die App den Fehler, statt später öffentlich zu posten
            await attachShowcasePost(challenge.id);
          } catch (error) {
            throw new remote.ShownError(remote.errorText(error));
          }
          localDispatch({ type: 'create', challenge });
          void attachRoutinePost(challenge.id);
          // Namen erwähnter Personen kommen im Hintergrund dazu
          void refreshChallenge(challenge.id).catch(() => undefined);
          return challenge.id;
        }
        const challenge: Challenge = {
          id: `vorher-nachher-${Date.now()}`,
          type: 'before_after',
          title: input.title.trim().slice(0, 60),
          beforeText: input.beforeText.trim() || undefined,
          authorId: s.currentUserId,
          groupId: input.groupId,
          private: !input.groupId && input.private ? true : undefined,
          localOnly: !input.groupId && !input.private && input.localOnly ? true : undefined,
          location: '',
          // Gleich offen, die App schließt nach 7 Tagen ab (Daria, 2026-11-09)
          status: 'open',
          text: beforeAfterBody({ beforeText: input.beforeText.trim() || undefined }),
          image: input.photo,
          imageBefore: input.photo,
          likedByMe: false,
          comments: [],
          createdAt: new Date().toISOString(),
          deadline: new Date(Date.now() + 7 * 24 * 3600_000).toISOString(),
        };
        localDispatch({ type: 'create', challenge });
        return challenge.id;
      },
      startTimer: async (id) => {
        if (!isDemo()) return live(id, () => remote.startBeforeAfterTimer(id), startTimerLocal);
        const c = find(id);
        if (c) put(startTimerLocal(c));
      },
      stopTimer: async (id) => {
        if (!isDemo()) return live(id, () => remote.stopBeforeAfterTimer(id), stopTimerLocal);
        const c = find(id);
        if (c) put(stopTimerLocal(c));
      },
      update: async (id, edit) => {
        if (!isDemo()) return live(id, () => remote.updateBeforeAfter(stateRef.current.currentUserId, id, edit), (c) => editLocal(c, edit));
        const c = find(id);
        if (c) put(editLocal(c, edit));
      },
      finish: async (id, edit) => {
        if (!isDemo()) {
          return live(
            id,
            async () => {
              if (edit) await remote.updateBeforeAfter(stateRef.current.currentUserId, id, edit);
              await remote.finishBeforeAfter(id);
            },
            (c) => finishLocal(c, edit),
          );
        }
        const found = find(id);
        if (found) put(finishLocal(found, edit));
      },
    };
  }, [localDispatch, refreshChallenge]);

  const value = useMemo(
    () => ({ ...state, groups: state.groups, allGroups: state.groups, dispatch, load, createChallenge, saveDraft, publishDraft, groupApi, unblock, beforeAfter, solveRiddle }),
    [state, dispatch, load, createChallenge, saveDraft, publishDraft, groupApi, unblock, beforeAfter, solveRiddle],
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore muss innerhalb von <StoreProvider> verwendet werden');
  return store;
}

export function useChallenge(id: string | undefined) {
  const { challenges, users } = useStore();
  const challenge = challenges.find((c) => c.id === id);
  const author = users.find((u) => u.id === challenge?.authorId);
  const assignee = users.find((u) => u.id === challenge?.assigneeId);
  return { challenge, author, assignee };
}

const unknownUser: User = { id: '', name: 'Unbekannt', firstName: 'Unbekannt' };

export function useCurrentUser(): User {
  const { users, currentUserId } = useStore();
  return users.find((u) => u.id === currentUserId) ?? { ...unknownUser, id: currentUserId };
}


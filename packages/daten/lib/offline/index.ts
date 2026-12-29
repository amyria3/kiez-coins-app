import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Alert, AppState, Platform } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { errorText } from '../errors';
import { handles, Offline, offlineResponse, routeOf, type Deps, type Files, type OfflineEvent } from './core';

/**
 * Speichern ohne Netz für die App (Maria, 29.12.2026). Die Logik steht in core.ts; hier hängen Gerätespeicher,
 * Netz, Sitzung und die Meldungen an die Person daran. supabase.ts gibt `offlineFetch` an den Supabase-Client.
 */

const listeners = new Set<(e: OfflineEvent) => void>();
let tokenSource: () => Promise<{ user: string; token: string } | null> = async () => null;

const deps: Deps = {
  // Das echte fetch, erst beim Aufruf gelesen (Tests und Vorführung können es ersetzen)
  fetch: (request) => fetch(request),
  storage: {
    get: (k) => AsyncStorage.getItem(k),
    set: (k, v) => AsyncStorage.setItem(k, v),
    remove: (k) => AsyncStorage.removeItem(k),
    keys: () => AsyncStorage.getAllKeys(),
  },
  token: () => tokenSource(),
  emit: (e) => listeners.forEach((l) => l(e)),
  files: Platform.OS === 'web' ? webFiles() : undefined,
};
const offline = new Offline(deps);

/**
 * Dateispeicher für Fotos, die ohne Netz warten. Im Browser hier (IndexedDB), in der App setzt ihn das Root-Layout
 * (expo-file-system), denn nicht jede App dieses Pakets bringt das native Modul mit. Muss vor der ersten Anfrage stehen.
 */
export function setOfflineFiles(files: Files) {
  deps.files = files;
}

/** Foto, das noch auf dem Gerät auf Netz wartet: Adresse der Datei, sonst `undefined` */
export const localPhotoUri = (path: string) => offline.localFile(path);

function webFiles(): Files | undefined {
  if (typeof indexedDB === 'undefined') return undefined;
  let db: Promise<IDBDatabase> | null = null;
  const open = () =>
    (db ??= new Promise((resolve, reject) => {
      const req = indexedDB.open('kiezcoins-offline', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('files');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
  const run = <T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>) =>
    open().then(
      (d) =>
        new Promise<T>((resolve, reject) => {
          const req = act(d.transaction('files', mode).objectStore('files'));
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        }),
    );
  const urls = new Map<string, string>();
  const urlOf = (name: string, bytes: Uint8Array) => {
    let url = urls.get(name);
    if (!url) {
      url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/jpeg' }));
      urls.set(name, url);
    }
    return url;
  };
  const get = async (name: string) => ((await run('readonly', (s) => s.get(name))) as Uint8Array | undefined) ?? null;
  return {
    put: async (name, bytes) => {
      await run('readwrite', (s) => s.put(bytes, name));
      return urlOf(name, bytes);
    },
    get,
    uri: async (name) => {
      const bytes = await get(name);
      return bytes ? urlOf(name, bytes) : null;
    },
    remove: async (name) => {
      await run('readwrite', (s) => s.delete(name));
    },
    removeAll: async (prefix) => {
      await run('readwrite', (s) => s.delete(IDBKeyRange.bound(prefix, `${prefix}\uffff`)));
    },
  };
}

/** `fetch` für den Supabase-Client */
export function offlineFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  // Alles außerhalb des Spiegels unverändert, ohne neues Request-Objekt (FormData mit Datei-URIs). Fotos nur als
  // Bytes (uploadPhoto in packages/posts), sonst ebenso unverändert.
  const bytes = init?.body instanceof ArrayBuffer || ArrayBuffer.isView(init?.body);
  if (!handles(url) || (routeOf(url)?.kind === 'upload' && !bytes)) {
    const method = (init?.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET')).toUpperCase();
    if (routeOf(url)?.kind !== 'rest' || (method !== 'GET' && method !== 'HEAD')) return fetch(input, init);
    return readOrOffline(input, init);
  }
  return offline.handle(new Request(input as RequestInfo, init));
}

/**
 * Lesen außerhalb des Spiegels: Ohne Netz gleich „kein Netz“ statt drei Wiederholungen mit Pausen (offlineResponse).
 * Ein kurzer zweiter Versuch fängt ein Wackeln der Verbindung ab.
 */
async function readOrOffline(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetch(input, init);
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') throw e;
      if (attempt >= 1) return offlineResponse();
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
}

/** Woher die Sitzung kommt (supabase.ts), ohne dass dieses Modul den Client einbindet */
export function setOfflineSession(source: typeof tokenSource) {
  tokenSource = source;
}

/** Was in der Warteschlange dieser Person liegt */
export const offlinePending = (user: string) => offline.pending(user);
/** Wenn der Stand dieser Person vom Gerät gelesen ist (auch wartende Fotos, `localPhotoUri`) */
export const offlineReady = (user: string) => offline.pending(user).then(() => undefined);
/**
 * Einen Stand für ohne Netz aufheben, z. B. den letzten Feed (Kalender). Liegt bei den übrigen Daten dieser Person
 * und wird beim Abmelden mit ihnen gelöscht (`clearOffline`).
 */
export async function keepForOffline(user: string, name: string, value: unknown) {
  try {
    await AsyncStorage.setItem(`offline:${user}:k:${name}`, JSON.stringify(value));
  } catch {
    // Speicher voll: dann ohne Netz eben ohne diesen Stand
  }
}
export async function keptForOffline<T>(user: string, name: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(`offline:${user}:k:${name}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
/** Jetzt nachsenden, z. B. vor dem Abmelden */
export const sendPendingNow = (user: string) => offline.flush(user);
/** Spiegel und Warteschlange dieser Person vom Gerät löschen */
export const clearOffline = (user: string) => offline.clear(user);

export function onOffline(listener: (e: OfflineEvent) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Nachgesendet: Bildschirme laden ihren Stand neu, z. B. der Tag im Kalender */
export function useOfflineSynced(reload: () => void) {
  useEffect(() => onOffline((e) => (e.type === 'synced' ? reload() : undefined)), [reload]);
}

/**
 * Vor dem Abmelden (Maria, 29.12.2026): zuerst nachsenden. Wartet danach noch etwas, fragt die App, denn beim Abmelden
 * wird es vom Gerät gelöscht. `true`: abmelden.
 */
export async function readyToSignOut(user: string | undefined): Promise<boolean> {
  if (!user) return true;
  await Promise.race([offline.flush(user), new Promise((resolve) => setTimeout(resolve, 8_000))]);
  const n = await offline.pending(user);
  if (!n) return true;
  return new Promise((resolve) =>
    Alert.alert(
      t('Noch nicht gesendet'),
      t('{n, plural, one {Ein Eintrag ohne Netz ist} other {# Einträge ohne Netz sind}} noch nicht beim Server angekommen. Beim Abmelden werden sie von diesem Gerät gelöscht.', { n }),
      [
        { text: t('Angemeldet bleiben'), style: 'cancel', onPress: () => resolve(false) },
        { text: t('Trotzdem abmelden'), style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
}

/** ids der ohne Netz angelegten Zeilen einer Tabelle, die noch auf Netz warten (Chat markiert sie) */
export function useOfflinePendingIds(user: string | undefined, table: string): ReadonlySet<string> {
  const [ids, setIds] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    if (!user) return setIds(new Set());
    let live = true;
    const read = () => void offline.pendingIds(user, table).then((next) => live && setIds(next));
    read();
    const off = onOffline((e) => (e.type === 'pending' || e.type === 'queued' || e.type === 'synced') && e.user === user && read());
    return () => {
      live = false;
      off();
    };
  }, [user, table]);
  return ids;
}

/** Wie viele Eingaben dieser Person noch auf Netz warten; 0 ohne Anmeldung */
export function useOfflinePending(user: string | undefined): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!user) return setN(0);
    let live = true;
    void offline.pending(user).then((p) => live && setN(p));
    const off = onOffline((e) => (e.type === 'pending' || e.type === 'queued') && e.user === user && setN(e.pending));
    return () => {
      live = false;
      off();
    };
  }, [user]);
  return n;
}

/** Jetzt versuchen, z. B. beim Antippen des Hinweises */
export const retryPendingNow = () => offline.retryNow();

// Netz zurück oder App wieder vorn: gleich nachsenden
AppState.addEventListener('change', (state) => {
  if (state === 'active') void offline.retryNow();
});
if (Platform.OS === 'web' && typeof window !== 'undefined') window.addEventListener('online', () => void offline.retryNow());

/**
 * Meldungen an die Person, einmal im Root-Layout jeder App. Abgelehnt: was nicht gespeichert ist und warum.
 * Auf zwei Geräten geändert: Sie wählt, welche Fassung bleibt; bis dahin steht die andere da, nichts geht still verloren.
 * Mehrere Ablehnungen kurz hintereinander (z. B. ein Haken an einer abgelehnten Aufgabe) kommen in einer Meldung.
 */
export function useOfflineAlerts() {
  useEffect(() => {
    let batch: string[] = [];
    let timer: ReturnType<typeof setTimeout> | null = null;
    const show = () => {
      timer = null;
      const lines = [...new Set(batch)];
      batch = [];
      Alert.alert(t('Nicht gespeichert'), lines.join('\n\n'));
    };
    return onOffline((e) => {
      if (e.type === 'rejected') {
        const code = (e.error as { code?: string } | null)?.code;
        const what = e.label ? t('„{name}“', { name: e.label }) : t('Ein Eintrag');
        batch.push(
          e.item.table === 'storage'
            ? code === 'file'
              ? t('Ein Foto, das ohne Netz wartete, ist nicht mehr auf diesem Gerät. Der Post erscheint ohne dieses Foto.')
              : `${t('Ein Foto, das ohne Netz wartete, hat der Server nicht angenommen.')}\n${errorText(e.error)}`
            : code === 'gone'
              ? t('{what} wurde auf einem anderen Gerät gelöscht oder beendet. Deine Änderung ohne Netz ist darum nicht gespeichert.', { what })
              : `${t('{what} war ohne Netz eingetragen. Der Server hat es nicht angenommen.', { what })}\n${errorText(e.error)}`,
        );
        timer ??= setTimeout(show, 600);
      }
      if (e.type === 'conflict') {
        const what = e.label ? t('„{name}“', { name: e.label }) : t('Ein Eintrag');
        Alert.alert(
          t('Auf zwei Geräten geändert'),
          t('{what} hast Du hier ohne Netz geändert, und inzwischen auch auf einem anderen Gerät. Welche Fassung soll bleiben?', { what }),
          [
            { text: t('Die vom anderen Gerät'), onPress: () => void e.keepTheirs() },
            { text: t('Meine von hier'), onPress: () => void e.keepMine() },
          ],
          { cancelable: false },
        );
      }
    });
  }, []);
}

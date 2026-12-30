import { Directory, File, Paths } from 'expo-file-system';

import type { Files } from './core';

/**
 * Nur in Apps laden, deren Build das native Modul expo-file-system hat: KiezCoins und Kalender (dort kommt es mit
 * `expo` selbst, Autolinking, auch in Build 5). Gesetzt im Root-Layout jeder App mit `setOfflineFiles`.
 * Fotos, die ohne Netz auf das Hochladen warten (packages/daten/lib/offline), im Dokumente-Ordner der App: Den leert
 * das System nicht wie den Zwischenspeicher. Nach dem Hochladen und beim Abmelden werden sie gelöscht.
 */
const folder = () => {
  const dir = new Directory(Paths.document, 'ohne-netz');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
};
const fileOf = (name: string) => new File(folder(), `${name.replace(/[^a-zA-Z0-9_-]/g, '-')}.jpg`);

export const offlineFiles: Files = {
  put: async (name, bytes) => {
    const file = fileOf(name);
    file.create({ overwrite: true });
    await file.write(bytes);
    return file.uri;
  },
  get: async (name) => {
    const file = fileOf(name);
    return file.exists ? file.bytes() : null;
  },
  uri: async (name) => {
    const file = fileOf(name);
    return file.exists ? file.uri : null;
  },
  remove: async (name) => {
    const file = fileOf(name);
    if (file.exists) file.delete();
  },
  removeAll: async (prefix) => {
    for (const item of folder().list()) if (item instanceof File && item.name.startsWith(prefix)) item.delete();
  },
};

import { localPhotoUri } from '@kiezcoins/daten/lib/offline';

import type { Challenge } from './types';

/**
 * Fotos, die ohne Netz noch auf dem Gerät warten, von dort zeigen (`@kiezcoins/daten/lib/offline`). Im Browser gilt die
 * Adresse einer solchen Datei nur bis zum Neuladen; der letzte gespeicherte Stand (KiezCoins `startCache`, Kalender-Feed) hätte sonst nach einem
 * Neustart ohne Netz eine tote Adresse und der Post ein leeres Bild (Probe 29.12.2026).
 */
export function withLocalPhotos(challenges: Challenge[]): Challenge[] {
  let changed = false;
  const next = challenges.map((c) => {
    const main = c.imagePath ? localPhotoUri(c.imagePath) : undefined;
    const extras = c.extraImages?.map((e) => {
      const uri = e.path ? localPhotoUri(e.path) : undefined;
      return uri ? { ...e, photo: { uri } } : e;
    });
    const extrasChanged = !!extras && extras.some((e, i) => e !== c.extraImages![i]);
    if (!main && !extrasChanged) return c;
    changed = true;
    return { ...c, ...(main ? { image: { uri: main } } : {}), ...(extrasChanged ? { extraImages: extras } : {}) };
  });
  return changed ? next : challenges;
}

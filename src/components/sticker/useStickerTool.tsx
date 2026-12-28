import { useMemo, useState } from 'react';
import { Alert } from 'react-native';

import { MAX_STICKERS_ON_PHOTO, newSticker, type PlacedSticker } from '../../data/stickerPlacement';
import { t } from '@kiezcoins/sprache/texts';
import type { ImageSource } from '../../data/types';
import { StickerChooser, useStickerCollections } from './StickerChooser';
import { StickersOnPhoto } from './StickerLayer';

/**
 * Sticker beim Erstellen eines Bilds (Maria Arkadieff, 2026-12-10): Knopf auf dem Foto, Ebene über dem Foto und die
 * Kollektionen als Dialog. Der Knopf fehlt, solange es keine Sticker gibt (Freischaltung `sticker` aus, Migration
 * nicht eingespielt oder Notaus).
 */
export function useStickerTool(value: PlacedSticker[] | undefined, onChange: (value: PlacedSticker[]) => void) {
  const { available, collections } = useStickerCollections();
  const [open, setOpen] = useState(false);
  const list = useMemo(() => value ?? [], [value]);
  // Frisch hochgeladene Sticker zeigt die App aus dem Gerät, bis ein Link zur Datei da ist
  const sources = useMemo(() => {
    const map = new Map<string, ImageSource>();
    for (const c of collections) for (const s of c.stickers) if (s.source) map.set(s.path, s.source);
    return map;
  }, [collections]);

  const onSticker = available
    ? () => {
        if (list.length >= MAX_STICKERS_ON_PHOTO) {
          Alert.alert(t('Mehr Sticker passen nicht'), t('Auf einem Foto kleben höchstens {n} Sticker.', { n: MAX_STICKERS_ON_PHOTO }));
          return;
        }
        setOpen(true);
      }
    : undefined;

  const layer = list.length ? <StickersOnPhoto value={list} onChange={onChange} sources={sources} /> : null;
  const chooser = open ? (
    <StickerChooser
      onClose={() => setOpen(false)}
      onPick={(s) => {
        onChange([...list, newSticker(s.path, list, Math.random())]);
        setOpen(false);
      }}
    />
  ) : null;
  return { onSticker, layer, chooser };
}

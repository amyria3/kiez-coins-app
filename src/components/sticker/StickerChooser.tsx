import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { errorText } from '@kiezcoins/daten/lib/errors';
import {
  addStickers,
  COLLECTION_NAME_MAX,
  createCollection,
  deleteCollection,
  deleteSticker,
  loadCollections,
  MAX_COLLECTIONS,
  MAX_STICKERS_PER_COLLECTION,
  pickStickerImages,
  renameCollection,
  type Sticker,
  type StickerCollection,
} from '../../data/stickers';
import { useStore } from '../../data/store';
import { t } from '@kiezcoins/sprache/texts';
import { useFeature } from '../../data/unlock';
import { themed, color, radius, space, text } from '@kiezcoins/ui/theme/tokens';
import { AddSlot } from '../AddSlot';
import { Button } from '@kiezcoins/ui/components/Button';
import { Explanation, Notice } from '@kiezcoins/ui/components/Content';
import { Dialog } from '@kiezcoins/ui/components/Dialog';
import { FieldScrollView } from '@kiezcoins/ui/components/Nudge';
import { TextField } from '@kiezcoins/ui/components/Form';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { Text } from '@kiezcoins/ui/components/T';

/**
 * Eigene Sticker-Kollektionen auswählen und anlegen (Maria Arkadieff, 2026-12-10). Öffnet sich über den Sticker-Knopf
 * auf dem Foto beim Erstellen. Anlegen geschieht dort, wo das Neue erscheint (AddSlot): unter den Kollektionen eine neue
 * Kollektion, im Raster einer Kollektion weitere Sticker. Drei Punkte am Namen: umbenennen oder löschen. Lange drücken
 * auf einen Sticker nimmt ihn aus der Kollektion. Rückfragen stehen im Dialog selbst.
 */

/** Einmal je Sitzung geladen; `null` heißt: Tabellen fehlen oder Notaus, dann gibt es keinen Sticker-Knopf */
let cached: StickerCollection[] | null | undefined;
const listeners = new Set<(c: StickerCollection[] | null) => void>();
const publish = (c: StickerCollection[] | null) => {
  cached = c;
  listeners.forEach((l) => l(c));
};

/** Eigene Kollektionen und ob es Sticker überhaupt gibt (Freischaltung `sticker`, Migration eingespielt) */
export function useStickerCollections() {
  const { mode, currentUserId } = useStore();
  const allowed = useFeature('sticker') && mode === 'live' && !!currentUserId;
  const [collections, setCollections] = useState<StickerCollection[] | null | undefined>(cached);
  useEffect(() => {
    listeners.add(setCollections);
    if (allowed && cached === undefined) loadCollections().then(publish);
    return () => {
      listeners.delete(setCollections);
    };
  }, [allowed]);
  return { available: allowed && !!collections, collections: collections ?? [], update: publish };
}

const TILE = 64;

export function StickerChooser({ onPick, onClose }: { onPick: (sticker: Sticker) => void; onClose: () => void }) {
  const { currentUserId } = useStore();
  const { height } = useWindowDimensions();
  const { collections, update } = useStickerCollections();
  // Eigene zählen für Erklärung und Grenze; KiezCoins-Sticker stehen nur zum Aufkleben da
  const ownCount = collections.filter((c) => !c.shared).length;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // Name einer neuen Kollektion (`id` leer) oder einer, die umbenannt wird
  const [naming, setNaming] = useState<{ id?: string; name: string } | null>(null);
  // Offenes Menü einer Kollektion (drei Punkte), `confirm`: Löschen wird gerade bestätigt
  const [menu, setMenu] = useState<{ id: string; confirm: boolean } | null>(null);
  // Sticker, der gerade aus der Kollektion genommen werden soll (lange gedrückt)
  const [removing, setRemoving] = useState<Sticker | null>(null);

  // Rückfragen und Fehler stehen im Dialog selbst: Ein zweiter Dialog läge im Browser hinter diesem
  const failed = (error: unknown) => setProblem(`${t('Nicht gespeichert.')} ${errorText(error)}`);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch (error) {
      failed(error);
    } finally {
      setBusy(false);
    }
  };

  const upload = async (collection: StickerCollection, all = collections) => {
    const uris = await pickStickerImages(MAX_STICKERS_PER_COLLECTION - collection.stickers.length);
    if (!uris.length) return;
    await run(async () => {
      const added = await addStickers(currentUserId, collection.id, uris);
      update(all.map((c) => (c.id === collection.id ? { ...c, stickers: [...c.stickers, ...added] } : c)));
    });
  };

  const saveName = async () => {
    if (!naming?.name.trim()) return;
    let made: StickerCollection | undefined;
    await run(async () => {
      if (naming.id) {
        await renameCollection(naming.id, naming.name);
        update(collections.map((c) => (c.id === naming.id ? { ...c, name: naming.name.trim() } : c)));
      } else {
        made = await createCollection(naming.name);
        update([...collections, made]);
      }
      setNaming(null);
    });
    // Gleich die ersten Sticker wählen: Eine leere Kollektion ist noch nichts
    if (made) await upload(made, [...collections, made]);
  };

  const remove = (collection: StickerCollection) =>
    run(async () => {
      await deleteCollection(collection);
      update(collections.filter((c) => c.id !== collection.id));
      setMenu(null);
    });

  const takeOut = (collection: StickerCollection, sticker: Sticker) =>
    run(async () => {
      await deleteSticker(sticker);
      update(collections.map((c) => (c.id === collection.id ? { ...c, stickers: c.stickers.filter((x) => x.id !== sticker.id) } : c)));
      setRemoving(null);
    });

  const nameField = naming ? (
    <View style={styles.block}>
      <TextField
        label={naming.id ? 'Neuer Name' : 'Name der Kollektion'}
        value={naming.name}
        onChangeText={(name) => setNaming({ ...naming, name: name.slice(0, COLLECTION_NAME_MAX) })}
        maxLength={COLLECTION_NAME_MAX}
        autoFocus
        onSubmitEditing={saveName}
        returnKeyType="done"
      />
      <Button
        label={naming.id ? 'Speichern' : 'Anlegen'}
        busy={busy}
        onPress={saveName}
        disabled={!naming.name.trim()}
        whyDisabled={() => setProblem(t('Gib der Kollektion einen Namen.'))}
      />
      <Button label="Abbrechen" variant="ghost" onPress={() => setNaming(null)} />
    </View>
  ) : null;

  return (
    // Im Modal wie der Zuschnitt (PhotoCropper): Der Dialog liegt sonst nur über dem Formular, nicht über der Seite
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Dialog title="Deine Sticker" onDismiss={onClose} avoidKeyboard buttons={<Button label="Schließen" variant="secondary" onPress={onClose} />}>
        {/* Höchstens so hoch, dass Titel, Knopf und 24 Luft rundum im Fenster bleiben */}
        <FieldScrollView style={[styles.scroll, { maxHeight: Math.max(240, height - 280) }]} contentContainerStyle={styles.content}>
          {ownCount ? null : (
            <Explanation
              question="Was sind eigene Sticker?"
              answer="Bilder mit durchsichtigem Grund, am besten PNG. Du legst sie in Kollektionen ab, die nur Du siehst. Klebst Du einen auf das Foto eines Posts, sehen ihn alle, die den Post sehen."
            />
          )}
          {collections.map((c, n) => (
            <View key={c.id} style={styles.collection}>
              {naming?.id === c.id ? (
                nameField
              ) : c.shared ? (
                <Text noTranslate style={styles.name} numberOfLines={1}>
                  {c.name}
                </Text>
              ) : (
                <View style={styles.head}>
                  <Text noTranslate style={styles.name} numberOfLines={1}>
                    {c.name}
                  </Text>
                  <IconButton
                    icon="more"
                    iconSize={18}
                    accessibilityLabel={t('Kollektion „{name}“ verwalten', { name: c.name })}
                    onPress={() => setMenu(menu?.id === c.id ? null : { id: c.id, confirm: false })}
                  />
                </View>
              )}
              {menu?.id === c.id ? (
                menu.confirm ? (
                  <View style={styles.block}>
                    <Notice variant="warning" message={t('Kollektion „{name}“ löschen? Sticker, die schon auf Deinen Posts kleben, bleiben dort.', { name: c.name })} />
                    <Button label="Löschen" variant="danger" busy={busy} onPress={() => remove(c)} />
                    <Button label="Abbrechen" variant="ghost" onPress={() => setMenu(null)} />
                  </View>
                ) : (
                  <View style={styles.block}>
                    <Button
                      label="Umbenennen"
                      variant="secondary"
                      onPress={() => {
                        setMenu(null);
                        setNaming({ id: c.id, name: c.name });
                      }}
                    />
                    <Button label="Kollektion löschen" variant="danger" onPress={() => setMenu({ id: c.id, confirm: true })} />
                  </View>
                )
              ) : null}
              <View style={styles.grid}>
                {c.stickers.map((s) => (
                  <Pressable
                    key={s.id}
                    accessibilityRole="button"
                    accessibilityLabel={t('Sticker aufkleben')}
                    accessibilityHint={c.shared ? undefined : t('Drücke lange auf einen Sticker, um ihn aus der Kollektion zu nehmen.')}
                    onPress={() => onPick(s)}
                    onLongPress={c.shared ? undefined : () => setRemoving(s)}
                    delayLongPress={450}
                    style={({ pressed }) => [styles.tile, (pressed || removing?.id === s.id) && styles.pressed]}
                  >
                    <Image source={s.source} contentFit="contain" style={styles.tileImage} />
                  </Pressable>
                ))}
                {!c.shared && c.stickers.length < MAX_STICKERS_PER_COLLECTION ? (
                  <AddSlot tile seed={n} label="Sticker hinzufügen" onPress={() => !busy && upload(c)} style={styles.tileSize} />
                ) : null}
              </View>
              {removing && c.stickers.some((s) => s.id === removing.id) ? (
                <View style={styles.block}>
                  <Notice variant="warning" message="Diesen Sticker aus der Kollektion nehmen? Auf Posts, auf denen er schon klebt, bleibt er." />
                  <Button label="Herausnehmen" variant="danger" busy={busy} onPress={() => takeOut(c, removing)} />
                  <Button label="Abbrechen" variant="ghost" onPress={() => setRemoving(null)} />
                </View>
              ) : null}
            </View>
          ))}
          {naming && !naming.id ? (
            nameField
          ) : ownCount < MAX_COLLECTIONS ? (
            <AddSlot label="Neue Kollektion" hint={ownCount ? undefined : 'Nur Du siehst Deine Kollektionen.'} onPress={() => setNaming({ name: '' })} />
          ) : null}
          {busy ? <Notice message="Wird gespeichert …" /> : null}
          {problem ? <Notice variant="warning" message={problem} /> : null}
        </FieldScrollView>
      </Dialog>
    </Modal>
  );
}

const styles = themed(() => StyleSheet.create({
  scroll: { flexGrow: 0 },
  content: { gap: space[24] },
  collection: { gap: space[8] },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[8] },
  name: { ...text.label, color: color.text.primary, flexShrink: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8] },
  tile: { width: TILE, height: TILE, borderRadius: radius.md, backgroundColor: color.bg.surface, overflow: 'hidden' },
  tileSize: { width: TILE, height: TILE },
  // Luft rundum, damit kein Sticker an die Kante der Kachel stößt
  tileImage: { position: 'absolute', top: space[6], right: space[6], bottom: space[6], left: space[6] },
  pressed: { opacity: 0.6 },
  block: { gap: space[12] },
}));

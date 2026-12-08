import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { CROSSPOST_PLATFORMS, crosspostTargets, type LivePlatform } from '../data/crosspost';
import { t } from '../data/texts';
import { themed, color, space, text } from '../theme/tokens';
import { Button } from './Button';
import { SwitchRow } from './Form';
import { Dialog } from './Dialog';
import { Text } from './T';

/**
 * Rückfrage beim Löschen und Wiederherstellen weitergeposteter Posts (Daria, 05.11.2026): pro Plattform ein Schalter,
 * alle vorausgewählt wie beim Posten. Der Text darüber nennt die gewählten Plattformen und ändert sich mit den Schaltern.
 * Läuft auf allen Plattformen (anders als `Alert.alert`, das keine Schalter kann).
 */
type Request = {
  kind: 'delete' | 'restore';
  platforms: LivePlatform[];
  resolve: (selected: LivePlatform[] | null) => void;
};

let show: ((request: Request) => void) | undefined;

/** Gibt die gewählten Plattformen zurück, `null` bei „Abbrechen“. */
export function askCrosspost(kind: Request['kind'], platforms: LivePlatform[]): Promise<LivePlatform[] | null> {
  return new Promise((resolve) => {
    if (show) show({ kind, platforms, resolve });
    else resolve(platforms);
  });
}

/**
 * Vor dem Wiederherstellen: Wurde der Post beim Löschen auch auf anderen Plattformen gelöscht, fragt der Dialog,
 * wo er wieder gepostet wird. Gibt die Auswahl zurück ([] ohne Weiterposts), `null` bei „Abbrechen“.
 */
export async function restoreWithChoice(challengeId: string): Promise<LivePlatform[] | null> {
  const targets = await crosspostTargets(challengeId, 'restore');
  return targets.length ? askCrosspost('restore', targets) : [];
}

const label = (p: LivePlatform) => CROSSPOST_PLATFORMS.find((x) => x.key === p)?.label ?? p;
const list = (platforms: LivePlatform[]) => platforms.map(label).join(t(' und '));

/** Einmal im Root-Layout einbinden. */
export function CrosspostDialogHost() {
  const [request, setRequest] = useState<Request>();
  const [selected, setSelected] = useState<LivePlatform[]>([]);

  useEffect(() => {
    show = (r) => {
      setSelected(r.platforms);
      setRequest(r);
    };
    return () => {
      show = undefined;
    };
  }, []);

  if (!request) return null;
  const close = (result: LivePlatform[] | null) => {
    setRequest(undefined);
    request.resolve(result);
  };
  const isDelete = request.kind === 'delete';
  const message = isDelete
    ? selected.length
      ? t('Die Challenge verschwindet aus dem Feed und wird auch auf {platforms} gelöscht.', { platforms: list(selected) })
      : t('Die Challenge verschwindet aus dem Feed. Auf anderen Plattformen bleibt sie stehen.')
    : selected.length
      ? t('Die Challenge kommt zurück in den Feed und wird wieder auf {platforms} gepostet.', { platforms: list(selected) })
      : t('Die Challenge kommt zurück in den Feed, nur in KiezCoins.');

  return (
    <Dialog
      title={isDelete ? 'Challenge löschen?' : 'Challenge wiederherstellen?'}
      message={message}
      messageNoTranslate
      onDismiss={() => close(null)}
      buttons={
        <>
          <Button
            label={isDelete ? 'Löschen' : 'Wiederherstellen'}
            variant={isDelete ? 'danger' : 'primary'}
            onPress={() => close(selected)}
          />
          <Button label="Abbrechen" variant="ghost" onPress={() => close(null)} />
        </>
      }
    >
          <Text style={[text.caption, styles.message, styles.section]}>
            {isDelete ? 'Auch löschen auf' : 'Wieder posten auf'}
          </Text>
          {request.platforms.map((p) => (
            <SwitchRow
              key={p}
              label={label(p)}
              noTranslate
              value={selected.includes(p)}
              onValueChange={(on) => setSelected((s) => (on ? [...s.filter((x) => x !== p), p] : s.filter((x) => x !== p)))}
              style={styles.row}
            />
          ))}
    </Dialog>
  );
}

const styles = themed(() => StyleSheet.create({
  message: { color: color.text.secondary },
  section: { marginTop: space[8] },
  // Zeile ist SwitchRow, im Dialog ohne Polster
  row: { paddingVertical: 0 },
}));

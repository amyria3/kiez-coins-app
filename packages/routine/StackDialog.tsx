import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { STACK_NAME_MAX, type Stack } from '@kiezcoins/daten/data/stacks';
import { Button } from '@kiezcoins/ui/components/Button';
import { Dialog } from '@kiezcoins/ui/components/Dialog';
import { TextField } from '@kiezcoins/ui/components/Form';
import { space, themed } from '@kiezcoins/ui/theme/tokens';
import { noStack, pickOf, pickReady, StackChoice, type StackPick } from './StackChoice';

/**
 * Fragen zu Stapeln als Dialog: „Auf einen Stapel legen“ bzw. „Stapel wechseln“ und der Name eines neuen oder
 * umbenannten Stapels. Gemeinsam für KiezCoins (Routine) und den Kalender (Stapel), seit 2026-12-29 hier statt in
 * src/components/routine/stacks.tsx. `StackDialogHost` einmal je App einbinden.
 */
type Request =
  | { kind: 'pick'; title: string; stacks: Stack[]; current: string | null; resolve: (p: StackPick | null) => void }
  | { kind: 'name'; title: string; action: string; initial: string; resolve: (name: string | null) => void };

let show: ((r: Request) => void) | undefined;

/** „Auf einen Stapel legen“: gibt die Wahl zurück, `null` bei „Abbrechen“ */
export function askStack(stacks: Stack[], current: string | null): Promise<StackPick | null> {
  return new Promise((resolve) => {
    if (!show) return resolve(null);
    show({ kind: 'pick', title: current ? 'Stapel wechseln' : 'Auf einen Stapel legen', stacks, current, resolve });
  });
}

/** Name eines neuen Stapels oder neuer Name, `null` bei „Abbrechen“ */
export function askStackName(title: string, action: string, initial = ''): Promise<string | null> {
  return new Promise((resolve) => {
    if (!show) return resolve(null);
    show({ kind: 'name', title, action, initial, resolve });
  });
}

/** Einmal im Root-Layout einbinden. */
export function StackDialogHost() {
  const [request, setRequest] = useState<Request>();
  const [pick, setPick] = useState<StackPick>(noStack);
  const [name, setName] = useState('');
  useEffect(() => {
    show = (r) => {
      if (r.kind === 'pick') setPick(pickOf(r.current));
      else setName(r.initial);
      setRequest(r);
    };
    return () => {
      show = undefined;
    };
  }, []);
  if (!request) return null;
  const cancel = () => {
    setRequest(undefined);
    request.resolve(null);
  };
  if (request.kind === 'name') {
    const ready = name.trim().length > 0;
    const save = () => {
      if (!ready) return;
      setRequest(undefined);
      request.resolve(name.trim());
    };
    return (
      <Dialog
        title={request.title}
        onDismiss={cancel}
        avoidKeyboard
        buttons={
          <>
            <Button label={request.action} onPress={save} disabled={!ready} />
            <Button label="Abbrechen" variant="ghost" onPress={cancel} />
          </>
        }
      >
        <View style={styles.dialogBody}>
          <TextField label="Name des Stapels" placeholder="z. B. Umzug" value={name} onChangeText={setName} onSubmitEditing={save} maxLength={STACK_NAME_MAX} autoFocus />
        </View>
      </Dialog>
    );
  }
  const changed = pick.creating || pick.id !== request.current;
  const save = () => {
    setRequest(undefined);
    request.resolve(pick);
  };
  return (
    <Dialog
      title={request.title}
      message={request.current ? 'Tippe auf den gewählten Stapel, um die Karte herunterzunehmen.' : undefined}
      onDismiss={cancel}
      avoidKeyboard
      buttons={
        <>
          <Button label={request.current && !pick.creating && !pick.id ? 'Vom Stapel entfernen' : 'Speichern'} onPress={save} disabled={!changed || !pickReady(pick)} />
          <Button label="Abbrechen" variant="ghost" onPress={cancel} />
        </>
      }
    >
      <View style={styles.dialogBody}>
        <StackChoice stacks={request.stacks} value={pick} onChange={setPick} autoFocus />
      </View>
    </Dialog>
  );
}

const styles = themed(() => StyleSheet.create({
  dialogBody: { marginTop: space[8], gap: space[12] },
}));

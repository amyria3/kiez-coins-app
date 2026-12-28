import { useEffect, useState } from 'react';
import { Alert, Platform, type AlertButton } from 'react-native';

import { Dialog } from './Dialog';
import { Button } from './Button';

// Im Browser ist `Alert.alert` von react-native-web leer: Rückfragen wie „Challenge löschen?“ erscheinen dort nicht.
// WebAlertHost ersetzt `Alert.alert` in der Web-App durch einen eigenen Dialog im Stil der App.
// Die Screens rufen weiter `Alert.alert` auf, auf iOS und Android ändert sich nichts.

type Request = { title: string; message?: string; buttons: AlertButton[]; cancelable: boolean };

let show: ((dialog: Request) => void) | undefined;
const queue: Request[] = [];

if (Platform.OS === 'web') {
  Alert.alert = (title, message, buttons, options) => {
    const dialog: Request = {
      title,
      message: message ?? undefined,
      buttons: buttons?.length ? buttons : [{ text: 'OK' }],
      cancelable: options?.cancelable ?? true,
    };
    if (show) show(dialog);
    else queue.push(dialog);
  };
}

/** Einmal im Root-Layout einbinden. Rendert nur im Browser etwas. */
export function WebAlertHost() {
  const [dialogs, setDialogs] = useState<Request[]>([]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    show = (dialog) => setDialogs((current) => [...current, dialog]);
    if (queue.length) setDialogs(queue.splice(0));
    return () => {
      show = undefined;
    };
  }, []);

  const dialog = dialogs[0];
  if (!dialog) return null;

  function close(button?: AlertButton) {
    setDialogs((current) => current.slice(1));
    button?.onPress?.();
  }

  const cancel = dialog.buttons.find((b) => b.style === 'cancel');
  // Hauptaktion oben, „Abbrechen“ immer zuletzt
  const ordered = [...dialog.buttons.filter((b) => b.style !== 'cancel'), ...(cancel ? [cancel] : [])];
  const single = ordered.length === 1;

  return (
    <Dialog
      title={dialog.title}
      message={dialog.message}
      onDismiss={() => dialog.cancelable && cancel && close(cancel)}
      buttons={ordered.map((button, i) => (
            <Button
              key={`${button.text}-${i}`}
              label={button.text ?? 'OK'}
              onPress={() => close(button)}
              variant={
                button.style === 'destructive'
                  ? 'danger'
                  : button.style === 'cancel'
                    ? 'ghost'
                    : single || i === 0
                      ? 'primary'
                      : 'secondary'
              }
            />
          ))}
    />
  );
}

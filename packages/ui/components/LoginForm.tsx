import { createElement, useRef, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { themed } from '@kiezcoins/ui/theme/tokens';

/**
 * Anmelden so, dass Passwort-Manager mitmachen (Rückmeldung aus dem Test, Daria 02.12.2026).
 *
 * Im Browser steht die Anmeldung in einem echten `<form>`: Erst dann erkennen Chrome, Safari, 1Password und Co.
 * E-Mail und Passwort als zusammengehörig, bieten gespeicherte Zugänge an und fragen nach dem Absenden, ob sie den
 * Zugang speichern sollen. Das Formular hat selbst keine Box (`display: contents`), das Layout bleibt das der Seite.
 * Abgeschickt wird über `submit()`: im Browser per `requestSubmit()`, damit der Manager das Absenden sieht, in der
 * App direkt. Ein eigener Absende-Knopf im Formular fehlt bewusst; Enter löst `onSubmitEditing` der Felder aus.
 */
export function useLoginForm(onSubmit: () => void) {
  const formRef = useRef<HTMLFormElement | null>(null);
  const latest = useRef(onSubmit);
  latest.current = onSubmit;
  const submit = () => {
    const form = formRef.current;
    if (Platform.OS === 'web' && form && typeof form.requestSubmit === 'function') form.requestSubmit();
    else latest.current();
  };
  const handleSubmit = (e: { preventDefault: () => void }) => {
    e.preventDefault();
    latest.current();
  };
  return { formRef, submit, handleSubmit };
}

export function LoginForm({ form, children }: { form: ReturnType<typeof useLoginForm>; children: ReactNode }) {
  if (Platform.OS !== 'web') return <>{children}</>;
  return createElement(
    'form',
    {
      ref: form.formRef,
      onSubmit: form.handleSubmit,
      noValidate: true,
      autoComplete: 'on',
      style: { display: 'contents' },
    },
    children,
  );
}

/**
 * Hält ein Feld bereit, ohne es zu zeigen: Es steht schon im Formular, nimmt aber keinen Platz und keinen Klick.
 * So findet der Passwort-Manager das Passwortfeld von Anfang an neben der E-Mail und kann beide zusammen
 * ausfüllen, auch solange noch der Code-Weg oder die Wahl zu sehen ist. Absolut gestellt, damit es keinen
 * zusätzlichen Abstand (`gap`) in der Spalte erzeugt. Für Bildschirmleser und Tab-Taste ist es unsichtbar.
 */
export function Standby({ active, children }: { active: boolean; children: ReactNode }) {
  // Immer dieselbe View, damit das Feld beim Umschalten nicht neu entsteht (der Manager verliert es sonst kurz).
  return (
    <View
      style={active ? undefined : styles.standby}
      pointerEvents={active ? 'auto' : 'none'}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      aria-hidden={!active}
    >
      {children}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  standby: { position: 'absolute', left: 0, right: 0, top: 0, opacity: 0, zIndex: -1 },
}));

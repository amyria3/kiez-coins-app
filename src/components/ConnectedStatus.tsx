import { StyleSheet, View } from 'react-native';
import { Chip } from './Form';
import { Text } from './T';
import { themed, color, shapes, space, stroke, text } from '../theme/tokens';

/**
 * Zustand „eingerichtet“ mit grünem Punkt, daneben auf Wunsch ein Knopf wie „Trennen“ oder „Link kopieren“
 * (Daria, 2026-11-09, Weiterposten). 2026-12-08 als eine Komponente für Weiterposten und Kalender, die ihn je
 * selbst gebaut hatten (Komponentenprüfung). `small`: in Caption-Größe unter dem Namen einer Schalterzeile.
 */
export function ConnectedStatus({
  label,
  small,
  action,
  actionActive,
  onAction,
}: {
  label: string;
  small?: boolean;
  action?: string;
  /** Knopf in Akzentfarbe, solange das, was er öffnet, offen ist */
  actionActive?: boolean;
  onAction?: () => void;
}) {
  return (
    <View style={styles.connected}>
      <View style={styles.dot} />
      <Text style={[small ? styles.caption : styles.body, styles.flex]}>{label}</Text>
      {action && onAction ? <Chip label={action} active={actionActive} onPress={onAction} /> : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  connected: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  // Grüner Punkt: eingerichtet. Klartext: Farbpunkt mit Linie in Tinte wie die Icons (Daria, 02.12.2026: „need black stroke“)
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: color.accent.confirmation,
    ...(shapes.inkOutline ? { borderWidth: stroke.primary, borderColor: color.text.primary } : null),
  },
  body: { ...text.body, color: color.text.primary },
  caption: { ...text.caption, color: color.text.secondary },
  flex: { flex: 1 },
}));

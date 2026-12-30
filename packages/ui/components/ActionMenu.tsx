import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';

import { ACTIONS, actionTone, splitEdit, type ActionId, type ActionTone } from '../lib/actions';
import { t } from '@kiezcoins/sprache/texts';
import { themed, color, size, space, stroke, text } from '@kiezcoins/ui/theme/tokens';
import { FloatingMenu, type Rect } from '@kiezcoins/ui/components/FloatingMenu';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { BadgeButton } from '@kiezcoins/ui/components/ListToggle';
import { Text } from '@kiezcoins/ui/components/T';

/**
 * Menüs aus einer Quelle (Daria, 01.12.2026): Welche Handlungen es gibt, wie sie heißen und welche Rolle sie haben,
 * steht in `data/actions.ts`. Die Seite sagt nur, was beim Tippen passiert. Fehlt dafür eine Funktion, steht der
 * Eintrag nicht da. Dieses Bauteil zeigt die Liste: als Menü hinter drei Punkten oder einer Pille, als Stift für
 * Bearbeiten, oder als Einträge in einem Menü, das die Seite selbst öffnet (Post-Ansicht).
 */

/**
 * Was beim Tippen passiert. `muted`: ausgegraut, aber tippbar (die Meldung erklärt, warum es nicht geht). `detail`: ein
 * kurzer Zusatz grau rechts im Eintrag, z. B. „noch 2“ bei „Pausentag nehmen“ (Blatt H).
 */
export type ActionRun = Partial<Record<ActionId, (() => void) | { onPress: () => void; muted?: boolean; detail?: string }>>;

export type ActionItem = { id: ActionId; label: string; tone: ActionTone; muted?: boolean; detail?: string; onPress: () => void };

/**
 * Kennungen in Einträge übersetzen, in ihrer Reihenfolge. `params` setzt Namen in die Wörter ein, z. B. `{group}`.
 */
export function resolveActions(ids: ActionId[], run: ActionRun, params?: Record<string, string>): ActionItem[] {
  return ids.flatMap((id) => {
    const r = run[id];
    if (!r) return [];
    const { onPress, muted, detail } = typeof r === 'function' ? { onPress: r, muted: false, detail: undefined } : r;
    return [{ id, label: t(ACTIONS[id].label, params), tone: actionTone(id), muted, detail, onPress }];
  });
}

/**
 * Die Einträge eines Menüs. Löschen und Melden rot (Daria, 01.12.2026), „Schließen“ in der Signalfarbe.
 * `divided`: Trennlinien zwischen den Einträgen, so steht es in der Post-Ansicht.
 */
export function ActionItems({ items, onDone, divided }: { items: ActionItem[]; onDone: () => void; divided?: boolean }) {
  return (
    <>
      {items.map((item, i) => (
        <Pressable
          key={item.id}
          accessibilityRole="menuitem"
          onPress={() => {
            onDone();
            item.onPress();
          }}
          style={({ pressed }) => [styles.menuItem, item.detail ? styles.withDetail : null, divided && i < items.length - 1 && styles.divider, pressed && styles.pressed]}
        >
          <Text
            style={[
              styles.menuText,
              item.tone === 'danger' && styles.danger,
              item.tone === 'signal' && styles.signal,
              item.muted && styles.muted,
            ]}
          >
            {item.label}
          </Text>
          {item.detail ? <Text style={styles.detail}>{item.detail}</Text> : null}
        </Pressable>
      ))}
    </>
  );
}

/**
 * Knopf, der das Menü an Ort und Stelle öffnet. Ohne `dots` eine Pille mit Rand und drei Punkten nach dem Wort, die
 * sagt, was verwaltet wird (Daria, 01.12.2026), z. B. „Schaufenster verwalten“. Mit `dots` nur die drei Punkte in
 * dieser Farbe, z. B. auf den Karten der Routine (Daria, 2026-11-13). `trigger` zeichnet einen eigenen Knopf (Kommentar).
 * Das Menü klappt dahin auf, wo Platz ist (FloatingMenu).
 */
export function ManageButton({
  items,
  style,
  dots,
  label = 'Schaufenster verwalten',
  openRef,
  trigger,
  minWidth = 220,
}: {
  items: ActionItem[];
  style?: object;
  dots?: string;
  label?: string;
  /** Öffnet das Menü von außen, z. B. beim Tippen auf eine Kalenderkarte */
  openRef?: { current: (() => void) | null };
  trigger?: (open: () => void) => ReactNode;
  minWidth?: number;
}) {
  const button = useRef<View>(null);
  const [anchor, setAnchor] = useState<Rect | null>(null);
  const open = () => button.current?.measureInWindow((x, y, w, h) => setAnchor({ x, y, w, h }));
  if (openRef) openRef.current = open;
  const close = () => setAnchor(null);
  // Beim Ausblenden steht das Menü noch an seinem Platz
  const last = useRef<Rect | null>(null);
  if (anchor) last.current = anchor;
  if (!items.length) return null;
  return (
    <>
      <View ref={button} collapsable={false} style={style}>
        {trigger ? (
          trigger(open)
        ) : dots ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(label)}
            hitSlop={8}
            onPress={open}
            style={({ pressed }) => [styles.dots, pressed && styles.pressed]}
          >
            {/* Überall `size.icon` wie Stift und Punkte in der Post-Ansicht (Daria, 01.12.2026: „Punkte kaum sichtbar“) */}
            <Icon name="more" color={dots} size={size.icon} />
          </Pressable>
        ) : (
          <BadgeButton label={label} icon="more" onPress={open} />
        )}
      </View>
      <MenuLayer open={!!anchor} onClose={close}>
        {last.current ? (
          <FloatingMenu anchor={last.current} minWidth={minWidth}>
            <ActionItems items={items} onDone={close} />
          </FloatingMenu>
        ) : null}
      </MenuLayer>
    </>
  );
}

const IOS = Platform.OS === 'ios';

/**
 * Die Ebene des Menüs: blendet ein und aus, ein Tippen daneben schließt. Am iPhone kein Modal, sondern eine Ebene über
 * allem: Ein Modal fängt beim Ausblenden noch jedes Tippen ab (Simulator 2026-12-30: Menü schließen, sofort „Habits“
 * tippen, 4 von 4 verloren). Beim Schließen lässt die Ebene Tippen sofort durch, das Menü blendet trotzdem aus.
 */
export function MenuLayer({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const fade = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(open);
  useEffect(() => {
    if (!IOS) return;
    if (open) setShown(true);
    Animated.timing(fade, {
      toValue: open ? 1 : 0,
      // Aus: langsam los, damit das Ausblenden zu sehen ist (Simulator 2026-12-30: mit Easing.out wirkte es wie 70 ms)
      duration: open ? 200 : 180,
      easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && !open) setShown(false);
    });
  }, [open, fade]);
  const body = (
    <>
      {/* Am iPhone schließt schon das Aufsetzen daneben, wie bei Apples Menüs: Bis der Finger wieder oben ist, lässt die
          Ebene Tippen schon durch (Simulator 2026-12-30: mit laufender Aufnahme kam ein schneller zweiter Tipp sonst zu früh) */}
      <Pressable style={StyleSheet.absoluteFill} onPressIn={IOS ? onClose : undefined} onPress={IOS ? undefined : onClose} accessibilityLabel={t('Menü schließen')} />
      {children}
    </>
  );
  if (!IOS)
    return (
      <Modal visible={open} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
        {body}
      </Modal>
    );
  if (!open && !shown) return null;
  return (
    <FullWindowOverlay unstable_accessibilityContainerViewIsModal={open}>
      <Animated.View pointerEvents={open ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { opacity: fade }]}>
        {body}
      </Animated.View>
    </FullWindowOverlay>
  );
}

/**
 * Stift für genau eine Aktion: dieses Element bearbeiten (Daria, 01.12.2026). Gleiche Fläche und Größe wie die drei
 * Punkte, damit beide an denselben Stellen sitzen. Regel: Stift = direkt bearbeiten, drei Punkte = Menü mit mehreren
 * Einträgen, Zahnrad = Einstellungen auf eigener Seite.
 */
export function EditButton({ ink, label, onPress, style }: { ink: string; label: string; onPress: () => void; style?: object }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(label)}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [styles.dots, style, pressed && styles.pressed]}
    >
      <Icon name="pencil" color={ink} size={size.icon} />
    </Pressable>
  );
}

/**
 * Stift und drei Punkte an einem Element nach der Regel aus `splitEdit`: Bearbeiten ist der Stift, alles Weitere steht
 * im Menü daneben. Gibt es nur Bearbeiten, steht nur der Stift. Erkannt an der Rolle, nicht am Wortlaut.
 */
export function ActionSet({
  items,
  ink,
  label,
  editLabel,
  style,
  gap,
}: {
  items: ActionItem[];
  ink: string;
  /** Vorgelesener Name der drei Punkte, z. B. „Mehr zum Kurztext“ */
  label: string;
  /** Vorgelesener Name des Stifts, z. B. „Kurztext bearbeiten“ */
  editLabel: string;
  style?: object;
  /** Abstand zwischen Stift und Punkten; ohne Angabe liegen die Flächen aneinander */
  gap?: number;
}) {
  const { edit, menu } = splitEdit(items);
  if (!edit && !menu.length) return null;
  return (
    <View style={[styles.set, gap !== undefined && { gap }, style]}>
      {edit ? <EditButton ink={ink} label={editLabel} onPress={edit.onPress} /> : null}
      {menu.length ? <ManageButton dots={ink} items={menu} label={label} /> : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  dots: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  // Eigene Ebene: Sonst liegen Blur und Tönung im Web über den Einträgen
  // Luft oben und unten, damit ein Eintrag über zwei Zeilen nicht an seine Nachbarn stößt; einzeilige bleiben gleich hoch
  menuItem: { position: 'relative', minHeight: size.touchTarget, justifyContent: 'center', paddingHorizontal: space[16], paddingVertical: space[8] },
  divider: { borderBottomWidth: stroke.ultraThin, borderBottomColor: color.line.hairline },
  menuText: { ...text.bodyLarge, color: color.text.primary },
  withDetail: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[16] },
  detail: { ...text.body, color: color.text.secondary },
  danger: { color: color.accent.error },
  signal: { color: color.accent.signal },
  muted: { color: color.text.secondary, opacity: 0.6 },
  // Stift und Punkte nebeneinander, Flächen ohne Abstand: Die Zeichen stehen so 20 px auseinander
  set: { flexDirection: 'row', alignItems: 'center' },
}));

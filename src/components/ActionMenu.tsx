import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ACTIONS, actionTone, splitEdit, type ActionId, type ActionTone } from '../data/actions';
import { t } from '../data/texts';
import { themed, color, size, space, stroke, text, withAlpha } from '../theme/tokens';
import { usePageGutter } from '../theme/layout';
import { Button } from './Button';
import { FloatingMenu, type Rect } from './FloatingMenu';
import { Icon, type IconName } from './icons/Icon';
import { BadgeButton } from './ListToggle';
import { TAB_BAR_HEIGHT, tabBarBottom } from './TabBar';
import { Text } from './T';

/**
 * Menüs aus einer Quelle (Daria, 01.12.2026): Welche Handlungen es gibt, wie sie heißen und welche Rolle sie haben,
 * steht in `data/actions.ts`. Die Seite sagt nur, was beim Tippen passiert. Fehlt dafür eine Funktion, steht der
 * Eintrag nicht da. Dieses Bauteil zeigt die Liste: als Menü hinter drei Punkten oder einer Pille, als Stift für
 * Bearbeiten, oder als Einträge in einem Menü, das die Seite selbst öffnet (Post-Ansicht).
 */

/** Was beim Tippen passiert. `muted`: ausgegraut, aber tippbar (die Meldung erklärt, warum es nicht geht) */
export type ActionRun = Partial<Record<ActionId, (() => void) | { onPress: () => void; muted?: boolean }>>;

export type ActionItem = { id: ActionId; label: string; tone: ActionTone; muted?: boolean; onPress: () => void };

/**
 * Kennungen in Einträge übersetzen, in ihrer Reihenfolge. `params` setzt Namen in die Wörter ein, z. B. `{group}`.
 */
export function resolveActions(ids: ActionId[], run: ActionRun, params?: Record<string, string>): ActionItem[] {
  return ids.flatMap((id) => {
    const r = run[id];
    if (!r) return [];
    const { onPress, muted } = typeof r === 'function' ? { onPress: r, muted: false } : r;
    return [{ id, label: t(ACTIONS[id].label, params), tone: actionTone(id), muted, onPress }];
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
          style={({ pressed }) => [styles.menuItem, divided && i < items.length - 1 && styles.divider, pressed && styles.pressed]}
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
      <Modal visible={!!anchor} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel={t('Menü schließen')} />
        {anchor ? (
          <FloatingMenu anchor={anchor} minWidth={minWidth}>
            <ActionItems items={items} onDone={close} />
          </FloatingMenu>
        ) : null}
      </Modal>
    </>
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

/**
 * Fächer (Daria, 01.12.2026: „Ich sollte hier unten diesen einen Button sehen, dann aber fächern alle anderen auf, und
 * unter diesem fixiert ist die normale Nav der App. Dieses Muster müssen wir wiederholen, so oft es geht.“)
 * Ein Hauptknopf steht fest über der unteren Leiste. Tippen fächert die übrigen Optionen senkrecht darüber auf, der
 * Hauptknopf wird zu „Schließen“ (Kreuz nach dem Label). Die Seite darunter deckt eine fast deckende Fläche ab, Tippen
 * daneben schließt. Gehört in den `tabBar`-Platz der Seite, vor die Leiste. Den Platz darunter hält `ACTION_FAN_SPACE`
 * frei. Was eine Option aufklappt (QR-Code, Formulare), zeigt die Seite selbst im Inhalt.
 * - `items`: Einträge aus `resolveActions` oder eigene mit `key`, von unten nach oben in der Reihenfolge der Liste.
 * - `trigger`: Wort des Hauptknopfs. `done` ersetzt es kurz nach einer Handlung (z. B. „Link kopiert“ mit Haken).
 */
export type FanItem = { key: string; label: string; onPress: () => void; busy?: boolean };

/** Platz unter dem Inhalt für den festen Hauptknopf */
export const ACTION_FAN_SPACE = 52 + space[12];

type ActionFanProps = {
  items: (ActionItem | FanItem)[];
  trigger: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  done?: { label: string; icon?: IconName } | null;
};

export function ActionFan({ items, trigger, open, onOpenChange, done }: ActionFanProps) {
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const show = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(show, { toValue: open ? 1 : 0, damping: 22, stiffness: 260, mass: 0.8, useNativeDriver: true }).start();
  }, [open, show]);
  const bottom = tabBarBottom(insets.bottom) + TAB_BAR_HEIGHT + space[12];

  return (
    <>
      {open ? (
        <Animated.View style={[StyleSheet.absoluteFill, styles.fanBackdrop, { opacity: show }]}>
          <Pressable style={StyleSheet.absoluteFill} accessibilityLabel={t('Optionen schließen')} onPress={() => onOpenChange(false)} />
        </Animated.View>
      ) : null}
      <View style={[styles.fan, { bottom, left: gutter, right: gutter }]} pointerEvents="box-none">
        {open ? (
          <View style={styles.fanList}>
            {items.map((item, i) => (
              <Animated.View
                key={'key' in item ? item.key : item.id}
                style={{
                  opacity: show,
                  // Von unten nach oben, der oberste Knopf kommt am weitesten
                  transform: [{ translateY: show.interpolate({ inputRange: [0, 1], outputRange: [(items.length - i) * 16, 0] }) }],
                }}
              >
                <Button
                  label={item.label}
                  variant="secondary"
                  busy={'busy' in item ? item.busy : undefined}
                  onPress={() => {
                    onOpenChange(false);
                    item.onPress();
                  }}
                />
              </Animated.View>
            ))}
          </View>
        ) : null}
        <Button
          label={done ? done.label : open ? t('Schließen') : trigger}
          icon={done ? done.icon : open ? 'close' : undefined}
          onPress={() => (done ? undefined : onOpenChange(!open))}
        />
      </View>
    </>
  );
}

const styles = themed(() => StyleSheet.create({
  // Fächer: fester Hauptknopf über der unteren Leiste, Optionen darüber
  fan: { position: 'absolute', gap: space[12] },
  fanList: { gap: space[12] },
  // Fast deckend: Die Optionen haben keine Fläche, die Seite darunter darf nicht durchscheinen
  fanBackdrop: { backgroundColor: withAlpha(color.bg.screen, 0.96) },
  dots: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  // Eigene Ebene: Sonst liegen Blur und Tönung im Web über den Einträgen
  menuItem: { position: 'relative', minHeight: size.touchTarget, justifyContent: 'center', paddingHorizontal: space[16] },
  divider: { borderBottomWidth: stroke.ultraThin, borderBottomColor: color.line.hairline },
  menuText: { ...text.bodyLarge, color: color.text.primary },
  danger: { color: color.accent.error },
  signal: { color: color.accent.signal },
  muted: { color: color.text.secondary, opacity: 0.6 },
  // Stift und Punkte nebeneinander, Flächen ohne Abstand: Die Zeichen stehen so 20 px auseinander
  set: { flexDirection: 'row', alignItems: 'center' },
}));

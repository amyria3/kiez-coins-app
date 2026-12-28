import { useEffect, useState, type ReactElement } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { createStack, STACK_NAME_MAX, type Stack } from '../../data/stacks';
import type { ShelfStack } from '../../data/stackView';
import type { Reminder } from '@kiezcoins/daten/data/reminders';
import { t } from '@kiezcoins/sprache/texts';
import { themed, color, space } from '@kiezcoins/ui/theme/tokens';
import { useColumnGap } from '@kiezcoins/ui/theme/layout';
import { Button } from '@kiezcoins/ui/components/Button';
import type { SaveState } from '@kiezcoins/ui/components/SaveMark';
import { QuestionHint } from '../Content';
import { Dialog } from '@kiezcoins/ui/components/Dialog';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Chip, ChipGroup, TextField } from '@kiezcoins/ui/components/Form';
import { ManageButton, resolveActions } from '@kiezcoins/ui/components/ActionMenu';
import { STACK_MENU } from '@kiezcoins/ui/lib/actions';
import { Text } from '@kiezcoins/ui/components/T';
import { HandButton } from './cards';
import { DayStack } from './stack';
import { stackStyles, styles as routineStyles } from './styles';

/**
 * Stapel (Daria, 2026-11-30: „Ich möchte Erinnerungen an mich, To-dos mit Fälligkeit oder ohne, einmalige Aufgaben in
 * Stapeln ablegen“). Hier stehen die Bausteine dafür:
 * - `StackShelf`: „Deine Stapel“ unter dem Tag. Jeder Stapel sieht aus wie ein Stapel bei „Nach Typ sortieren“:
 *   Punkt, Name, Anzahl, darunter derselbe Kartenstapel (`DayStack`). Eine zweite Darstellung gibt es nicht.
 * - `StackChoice`: Auswahl in Formular und Dialog, vorhandene Stapel als Chips und „Neuer Stapel“ mit Namensfeld.
 * - `StackDialogHost`: „Auf einen Stapel legen“ aus dem Kartenmenü und der Name beim Anlegen und Umbenennen.
 */

/** Gewählter Stapel: vorhandener (`id`), keiner (`null`) oder neu mit Namen (`creating`) */
export type StackPick = { id: string | null; creating: boolean; name: string };
export const noStack: StackPick = { id: null, creating: false, name: '' };
export const pickOf = (id: string | null | undefined): StackPick => ({ id: id ?? null, creating: false, name: '' });
/** Neu ohne Namen ist noch keine Wahl */
export const pickReady = (p: StackPick) => !p.creating || p.name.trim().length > 0;

/**
 * Macht aus der Wahl die id des Stapels und legt einen neuen dafür an. `null`: kein Stapel. `false`: Anlegen ging schief.
 */
export async function stackIdOf(p: StackPick): Promise<string | null | false> {
  if (!p.creating) return p.id;
  const made = await createStack(p.name);
  return made ? made.id : false;
}

/**
 * Chips der vorhandenen Stapel und „Neuer Stapel“. Ein Tipp auf den gewählten nimmt ihn weg, wie beim Lieblingstag
 * (Daria, 2026-11-16). „Neuer Stapel“ öffnet darunter das Feld für den Namen.
 */
export function StackChoice({
  stacks,
  value,
  onChange,
  autoFocus,
  nameLive,
}: {
  stacks: Stack[];
  value: StackPick;
  onChange: (p: StackPick) => void;
  autoFocus?: boolean;
  /** Beim Bearbeiten (live speichern): Verlassen des Namensfelds legt den Stapel an, daneben „✓ Gespeichert“ */
  nameLive?: { onBlur?: () => void; saveState?: SaveState };
}) {
  return (
    <>
      <ChipGroup>
        {stacks.map((s) => (
          <Chip
            key={s.id}
            label={s.name}
            noTranslate
            selected={!value.creating && value.id === s.id}
            onPress={() => onChange(!value.creating && value.id === s.id ? noStack : pickOf(s.id))}
          />
        ))}
        <Chip label="Neuer Stapel" selected={value.creating} onPress={() => onChange(value.creating ? noStack : { id: null, creating: true, name: '' })} />
      </ChipGroup>
      {value.creating ? (
        <TextField
          label="Name des Stapels"
          placeholder="z. B. Umzug"
          value={value.name}
          onChangeText={(name) => onChange({ ...value, name })}
          maxLength={STACK_NAME_MAX}
          autoFocus={autoFocus}
          {...nameLive}
        />
      ) : null}
    </>
  );
}

/** Was der Kartenstapel zeigen soll und was die Knöpfe tun */
export type StackActions = {
  /** Karte einer Erinnerung, ohne Namen des Stapels in der Kopfzeile */
  cardOf: (r: Reminder) => ReactElement;
  onNew: () => void;
  onAdd: (s: Stack) => void;
  onRename: (s: Stack) => void;
  onDelete: (s: Stack) => void;
};

/**
 * „Deine Stapel“ unter dem Tag. Überschrift mit „Neuer Stapel“ rechts. Ohne Stapel erklärt eine Frage, wofür sie sind.
 * Jeder Stapel: Kopf wie bei „Nach Typ“ mit „+ Aufgabe“ und „•••“ (Aufgabe hinzufügen, Umbenennen, Löschen), darunter seine Karten.
 */
export function StackShelf({ shelf, actions }: { shelf: ShelfStack[]; actions: StackActions }) {
  const g = useColumnGap();
  return (
    <View style={[styles.shelf, { gap: g.item }]}>
      <View style={styles.head}>
        <Text style={[routineStyles.groupTitle, styles.flex]} accessibilityRole="header">
          Deine Stapel
        </Text>
        <HandButton label="Neuen Stapel anlegen" icon="plus" tone={color.text.primary} onPress={actions.onNew} />
      </View>
      {shelf.length ? (
        shelf.map(({ stack, cards }) => {
          // Kopf: Name mit Anzahl in Klammern, „+ Aufgabe“ und „Auffächern“ als kleine Formen, rechts „•••“
          // (Daria, 2026-11-30: „Hier kleiner Button ‚+ Task‘“, „Form / stroke um + Task“, „App (7) Fan out Button“)
          const head = (toggle: (() => void) | undefined, open: boolean) => (
            <View style={stackStyles.groupHead}>
              <View style={[stackStyles.groupDot, { backgroundColor: color.routine.stack }]} />
              {/* Lange Namen kürzen, die Anzahl bleibt stehen */}
              {/* Ein Tipp auf Name und Anzahl fächert ebenfalls auf (Daria, 2026-11-30) */}
              <Pressable
                onPress={toggle}
                disabled={!toggle}
                accessibilityRole={toggle ? 'button' : undefined}
                accessibilityState={toggle ? { expanded: !!open } : undefined}
                accessibilityHint={toggle ? t(open ? 'Zusammenschieben' : 'Auffächern') : undefined}
                hitSlop={8}
                style={({ pressed }) => [styles.title, pressed && stackStyles.pressed]}
              >
                <Text noTranslate style={[stackStyles.groupName, styles.name]} numberOfLines={1}>
                  {stack.name}
                </Text>
                <Text noTranslate style={stackStyles.count}>{`(${cards.length})`}</Text>
                {/* Pfeil statt eigenem Knopf (Daria, 2026-12-01: „Button fan out konkurriert hier mit Task, das sollte
                    wohl der Pfeil sein neben dem Namen des Stapels und der Zahl“) */}
                {toggle ? (
                  <View style={[styles.chevron, { transform: [{ rotate: open ? '-90deg' : '90deg' }] }]}>
                    <Icon name="chevron-right" size={16} color={color.icon.trail ?? color.text.secondary} />
                  </View>
                ) : null}
              </Pressable>
              <View style={styles.tools}>
                <HandButton small label="Aufgabe" icon="plus" tone={color.text.primary} accessibilityLabel="Aufgabe hinzufügen" onPress={() => actions.onAdd(stack)} />
              </View>
              <View style={styles.flex} />
              <ManageButton
                dots={color.text.primary}
                label="Mehr zu diesem Stapel"
                items={resolveActions(STACK_MENU, {
                  addTask: () => actions.onAdd(stack),
                  rename: () => actions.onRename(stack),
                  delete: () => actions.onDelete(stack),
                })}
              />
            </View>
          );
          return (
            <View key={stack.id} style={[stackStyles.group, styles.group]}>
              {cards.length ? (
                <DayStack key={stack.id} cards={cards.map(actions.cardOf)} head={head} />
              ) : (
                <>
                  {head(undefined, false)}
                  {/* Hinzufügen steht im Kopf, hier nur der Hinweis */}
                  <Text style={routineStyles.dayBar}>{t('Noch nichts auf diesem Stapel.')}</Text>
                </>
              )}
            </View>
          );
        })
      ) : (
        <QuestionHint
          question="Wofür sind Stapel?"
          answer="Für To-dos, die zusammengehören, zum Beispiel alles für einen Umzug. Mit Frist oder ohne. Eine Aufgabe mit Frist liegt an ihrem Tag zusätzlich im Tagesstapel."
        />
      )}
    </View>
  );
}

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
  shelf: {},
  // Maria, 2026-12-21: „Kleine Elemente in Zeilen deutlich weniger gedrängt“, dann Pin „Hier auch ein wenig mehr Space“: 16 Luft unter „Deine Stapel“ zusätzlich zur Lücke der Spalte
  head: { flexDirection: 'row', alignItems: 'center', gap: space[16], marginBottom: space[16] },
  flex: { flex: 1 },
  // Lange Namen kürzen, Anzahl, Knöpfe und „•••“ bleiben stehen
  // Name, Anzahl und Pfeil: 6 statt 4 dazwischen (Maria, 2026-12-21, „weniger gedrängt“)
  title: { flexDirection: 'row', alignItems: 'center', gap: space[6], flexShrink: 1, minWidth: 64 },
  chevron: { marginLeft: space[4] },
  // Mehr Luft zwischen den Stapeln (Daria, 2026-12-01: „Mehr Space“)
  group: { marginBottom: space[24] },
  name: { flexShrink: 1 },
  // Kleine Formen im Kopf, mit etwas Abstand zum Namen
  // Vor „+ Aufgabe“ 24 statt 12 (Maria, 2026-12-21, „weniger gedrängt“): Der Knopf klebte am Pfeil
  tools: { flexDirection: 'row', alignItems: 'center', gap: space[8], marginLeft: space[12], flexShrink: 0 },
  dialogBody: { marginTop: space[8], gap: space[12] },
}));

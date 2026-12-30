// Probe im Simulator (2026-12-30): Sprechen-Fenster mit offenen Feldern, um Tastatur und Ortsvorschläge am iPhone zu
// prüfen. Der Ablauf kopiert diese Datei nach apps/kalender/components und zeigt sie statt der Seiten. Nie in die App.
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { FoundEvent } from '@kiezcoins/daten/data/messageEvents';
import { color } from '@kiezcoins/ui/theme/tokens';
import { SpeechPanel, type SpeechView } from './SpeechPanel';

const said = 'Morgen um 13.30 Uhr mit Larissa Kokonussreis kochen.';
const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
const event: FoundEvent = { title: 'Mit Larissa Kokonussreis kochen', onDate: tomorrow, atTime: '13:30', text: said };

export function SimProbe() {
  const insets = useSafeAreaInsets();
  const [view, setView] = useState<SpeechView>({
    step: 'confirm',
    said,
    question: 'Das System konnte in diesem Satz keinen Ort erkennen.',
    yes: 'So eintragen',
    event,
    editing: true,
  });
  const nothing = () => undefined;
  return (
    <View style={{ flex: 1, backgroundColor: color.bg.screen }}>
      <SpeechPanel
        view={view}
        bottom={insets.bottom}
        onStart={nothing}
        onEnable={nothing}
        onCancel={nothing}
        onAgain={nothing}
        onFinish={nothing}
        onStopWaiting={nothing}
        onConfirm={nothing}
        onEdit={nothing}
        onEdited={(e) => setView({ step: 'done', said, result: `„${e.title}“ steht im Kalender: ${e.place ?? ''}` })}
        onClose={nothing}
      />
    </View>
  );
}

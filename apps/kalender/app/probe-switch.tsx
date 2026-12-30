// PROBE (vorübergehend, 2026-12-30): Umschalter am iPhone messen. Wird vor dem Merge entfernt.
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { ViewSwitch, ViewSwitchClosed, type CalendarView } from '../components/ViewSwitch';

export default function Probe() {
  const [log, setLog] = useState<Record<string, unknown>>({});
  const [view, setView] = useState<CalendarView>('1');
  useEffect(() => {
    (globalThis as any).__segDebug = (tag: string, d: unknown) => setLog((l) => (JSON.stringify(l[tag]) === JSON.stringify(d) ? l : { ...l, [tag]: d }));
  }, []);
  useEffect(() => {
    const id = setInterval(() => console.log('SEGPROBE ' + JSON.stringify(log)), 3000);
    return () => clearInterval(id);
  }, [log]);
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, width: '100%', maxWidth: 512, alignSelf: 'center', paddingTop: 60 }}>
      <View style={{ paddingBottom: 16, maxWidth: 512 }}>
        <ViewSwitch view={view} onChange={setView} touch={() => {}} />
      </View>
      <Text style={{ fontSize: 10 }}>Variante ohne 0×0-Hülle:</Text>
      <View style={{ paddingBottom: 16, maxWidth: 512 }}>
        <ViewSwitch view={view} onChange={setView} touch={() => {}} probeVariant />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingBottom: 16 }}>
        <Text style={{ flex: 1 }}>Heute</Text>
        <ViewSwitchClosed view={view} onOpen={() => {}} />
      </View>
      <Text selectable style={{ fontSize: 9, fontFamily: 'Menlo' }}>{JSON.stringify(log, null, 1)}</Text>
    </ScrollView>
  );
}

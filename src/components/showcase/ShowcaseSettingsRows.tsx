import { Alert } from 'react-native';

import { deleteShowcase, type Showcase } from '../../data/showcase';
import { t } from '@kiezcoins/sprache/texts';
import { FieldGroup } from '@kiezcoins/ui/components/Content';
import { NavRow } from '@kiezcoins/ui/components/Rows';

/**
 * NFC-Sticker vorerst ganz ausgeblendet (Daria, 07.12.2026: „NFC kurz komplett ausblenden, uns auf alles andere
 * konzentrieren“). Code bleibt; auf true stellen, um Zeile und Bereich `nfc` wieder zu zeigen.
 */
export const NFC_STICKER = false;

/** Bereiche des Bildschirms `schaufenster/[id]/einstellungen` */
export type SettingsArea = 'sichtbarkeit' | 'posten' | 'aussehen' | 'adresse' | 'nfc';

/**
 * „Einstellungen“ auf der Seite „Schaufenster“ (2026-11-23): graue Zeilen mit Wert, jede öffnet einen kleinen eigenen
 * Bildschirm. Was sich an- und ausschalten lässt, steht als Schalter unter „Funktionen“, auch Sichtbarkeit und
 * Online-Buchung (Daria, 2026-11-23). Die Einladung (`sichtbarkeit`) öffnet der Schalter „Für alle sichtbar“ im
 * ausgeschalteten Zustand. Löschen ist die letzte Zeile, in Rot.
 */
export function ShowcaseSettingsRows({ showcase: s, onOpen, onDeleted }: { showcase: Showcase; onOpen: (area: SettingsArea) => void; onDeleted: () => void }) {
  // Hinweis nennt auch, was bleibt (Daria, 2026-12-01, Vorschlag „Schaufenster, Gruppe, Person“): Das Schaufenster ist
  // nur das Gesicht der Gruppe. Posts und Termine gehen mit (on delete cascade), die Gruppe mit ihren Mitgliedern bleibt.
  const remove = () =>
    Alert.alert(t('Schaufenster löschen?'), t('Alle Posts und Termine im Schaufenster verschwinden. Die Gruppe dahinter bleibt mit allen Mitgliedern. Das lässt sich nicht rückgängig machen.'), [
      { text: t('Abbrechen'), style: 'cancel' },
      {
        text: t('Löschen'),
        style: 'destructive',
        onPress: async () => {
          if (await deleteShowcase(s.id)) onDeleted();
        },
      },
    ]);

  return (
    <FieldGroup heading label="Einstellungen">
      <NavRow label="Wer darf posten?" onPress={() => onOpen('posten')} />
      <NavRow label="Aussehen" value={t('Farbe, Services')} onPress={() => onOpen('aussehen')} />
      <NavRow label="Adresse und Suchmaschinen" value={`kiezcoins.de/s/${s.slug}`} onPress={() => onOpen('adresse')} />
      {/* NFC-Sticker der Digitalen Visitenkarte (Daria, 2026-12-01: in die Einstellungen statt zu den Knöpfen der Karte) */}
      {NFC_STICKER ? <NavRow label="NFC-Sticker Anleitung" value={t('Visitenkarte zum Antippen')} onPress={() => onOpen('nfc')} /> : null}
      <NavRow label="Schaufenster löschen" tone="danger" onPress={remove} />
    </FieldGroup>
  );
}

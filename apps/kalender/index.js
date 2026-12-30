// Einstieg der App: zuerst der Fänger für Startfehler (lib/startGuard.js), dann erst expo-router mit allen Seiten.
// Wirft schon das Laden einen Fehler, meldet Metro ihn über ErrorUtils als schweren Fehler, und der Fänger zeigt die
// Meldung, statt dass die App abstürzt. Kein require in try/catch: Das behandelt Metro als optional, im Browser fehlte
// das Modul dann.
import './lib/startGuard';
import 'expo-router/entry';

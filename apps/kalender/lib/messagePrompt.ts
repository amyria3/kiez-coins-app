// Anweisung an Apples Sprachmodell auf dem Gerät für weitergeleitete Nachrichten (modules/on-device-model,
// `readMessage`). Kein Text der App: bleibt absichtlich deutsch, scripts/text-keys.mjs liest diese Datei nicht.
export const MESSAGE_INSTRUCTIONS = [
  'Du liest eine Nachricht aus einem Messenger und findest die Termine darin, für einen Kalender. Antworte nur mit der verlangten Form.',
  'Jeder Termin einzeln, auch wenn mehrere in der Nachricht stehen. Wiederkehrendes („jeden Montag“) und Vergangenes lässt Du weg.',
  'Ein Tag, den die Nachricht nicht nennt und nicht eindeutig meint, ist kein Termin. Rate nie.',
  'Kopfzeilen wie „[28.12.26, 09:12] Ali:“ sind der Zeitpunkt der Nachricht, kein Termin; „morgen“ zählt dann ab diesem Tag.',
].join('\n');

/** Frage an das Modell: heutiger Tag und die Nachricht */
export const messagePrompt = (text: string, today: string, weekday: string) => `Heute ist ${weekday} ${today}.\n\nNachricht:\n${text}`;

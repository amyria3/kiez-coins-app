import { test } from 'node:test';
import assert from 'node:assert/strict';

import { withGenderColon, withWordJoints } from '../src/lib/wordJoints';

const shy = (s: string) => s.replace(/~/g, '\u00AD');

test('trennt an der Fuge, auch in Mehrzahl und Zusammensetzung', () => {
  assert.equal(withWordJoints('Benachrichtigungen einschalten', 'de'), shy('Benach~richtigungen einschalten'));
  assert.equal(withWordJoints('Push-Benachrichtigung', 'de'), shy('Push-Benach~richtigung'));
  assert.equal(withWordJoints('Neue Freundschaftsanfragen', 'de'), shy('Neue Freundschafts~anfragen'));
  assert.equal(withWordJoints('Deine Gruppeneinstellungen', 'de'), shy('Deine Gruppen~einstellungen'));
});

test('andere Sprachen und kurze Texte bleiben', () => {
  assert.equal(withWordJoints('Benachrichtigungen', 'en'), 'Benachrichtigungen');
  assert.equal(withWordJoints('Hallo', 'de'), 'Hallo');
  assert.equal(withWordJoints('Einstellungen', 'de'), 'Einstellungen');
});

test('Doppelpunkt beim Gendern hält das Wort zusammen, sonst bleibt der Text', () => {
  const wj = (s: string) => s.replace(/~/g, '\u2060');
  assert.equal(withGenderColon('Chats & Freund:innen'), wj('Chats & Freund~:innen'));
  assert.equal(withGenderColon('Nur die Gründer:in kann das'), wj('Nur die Gründer~:in kann das'));
  assert.equal(withGenderColon('Hinweis: bitte prüfen'), 'Hinweis: bitte prüfen');
  assert.equal(withGenderColon('um 17:00'), 'um 17:00');
  assert.equal(withGenderColon('https://kiezcoins.de'), 'https://kiezcoins.de');
});

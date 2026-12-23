import { test } from 'node:test';
import assert from 'node:assert/strict';

import { withWordJoints } from '../src/lib/wordJoints';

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

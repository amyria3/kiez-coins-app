import { test } from 'node:test';
import assert from 'node:assert/strict';

import { devicesFor, type PushDevice } from '../supabase/functions/push/geraete';

const kc: PushDevice = { id: 'a', kind: 'expo', endpoint: 'A', app: 'kiezcoins' };
const old: PushDevice = { id: 'b', kind: 'web', endpoint: 'B' };
const kal: PushDevice = { id: 'c', kind: 'expo', endpoint: 'C', app: 'kalender' };

test('ohne Kalender-App bleibt alles bei KiezCoins', () => {
  assert.deepEqual(devicesFor('reminders', [kc, old]), [kc, old]);
  assert.deepEqual(devicesFor('messages', [kc, old]), [kc, old]);
});

test('Erinnerungen gehen nur an die Kalender-App, wenn es sie gibt', () => {
  assert.deepEqual(devicesFor('reminders', [kc, kal]), [kal]);
});

test('alles andere geht nie an die Kalender-App', () => {
  assert.deepEqual(devicesFor('messages', [kc, kal]), [kc]);
  assert.deepEqual(devicesFor('friends', [kal]), []);
});

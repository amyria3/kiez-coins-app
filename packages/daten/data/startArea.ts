import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { placePoint } from './placeSearch';
import type { Point } from './travel';

/**
 * Startpunkt, wenn sonst keiner passt (Maria Arkadieff, 2026-12-30: „Kiez nutzen und nach Deinen Orten fragen“, „Das
 * ist ein Schalter, der an sein darf“): Ohne Termin davor, passenden Ort und Zuhause schätzt der Kalender ab dem Kiez aus
 * dem Profil. Wer keinen Kiez hat (nur Kalender, kein KiezCoins Social), trägt einmal einen Ort ein: eine Straße, einen
 * Stadtteil oder was die Ortssuche sonst findet. Beides bleibt auf dem Gerät: der Schalter, der eingetragene Ort mit
 * Namen und auf etwa 100 m gerundetem Punkt. Den Punkt des Kiezes sucht die App bei Photon wie jeden Ort.
 */
export type StartArea = { name: string; point: Point };

const KIEZ_KEY = 'kalender.start-kiez';
const AREA_KEY = 'kalender.start-ort';
const askedKey = (userId: string) => `kalender.start-gefragt:${userId}`;

type State = { kiezOn: boolean; area: StartArea | null };
let state: State = { kiezOn: true, area: null };
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

const subscribe = (l: () => void) => {
  if (!loaded) {
    loaded = true;
    Promise.all([AsyncStorage.getItem(KIEZ_KEY), AsyncStorage.getItem(AREA_KEY)])
      .then(([kiez, area]) => {
        const parsed = area ? (JSON.parse(area) as StartArea) : null;
        state = { kiezOn: kiez !== 'aus', area: parsed?.name && parsed.point ? parsed : null };
        emit();
      })
      .catch(() => {});
  }
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** Schalter „Ab dem Kiez schätzen“ (ab Werk an) und der selbst eingetragene Ort */
export function useStartArea(): State {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

export function setKiezStart(on: boolean) {
  state = { ...state, kiezOn: on };
  emit();
  AsyncStorage.setItem(KIEZ_KEY, on ? 'an' : 'aus').catch(() => {});
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Eingetragenen Ort merken (nur gerundeter Punkt) oder mit `null` vergessen */
export function setStartArea(area: StartArea | null) {
  const next = area ? { name: area.name.trim(), point: { latitude: round3(area.point.latitude), longitude: round3(area.point.longitude) } } : null;
  state = { ...state, area: next };
  emit();
  (next ? AsyncStorage.setItem(AREA_KEY, JSON.stringify(next)) : AsyncStorage.removeItem(AREA_KEY)).catch(() => {});
}

const centers = new Map<string, Promise<Point | null>>();

/** Mitte des Kiezes als Punkt (erster Treffer der Ortssuche), je Kiez einmal gesucht; `null` ohne Treffer */
export function kiezCenter(kiez: string): Promise<Point | null> {
  const key = kiez.trim();
  if (!centers.has(key)) {
    const found = placePoint(key)
      .then((p) => (p ? { latitude: round3(p.latitude), longitude: round3(p.longitude) } : null))
      .catch(() => null);
    centers.set(key, found);
    // Ohne Netz später noch einmal versuchen
    found.then((p) => p || centers.delete(key));
  }
  return centers.get(key)!;
}

/** Hat die Krabbe auf diesem Gerät schon nach dem Startpunkt gefragt? */
export async function startAsked(userId: string): Promise<boolean> {
  return !!(await AsyncStorage.getItem(askedKey(userId)).catch(() => '1'));
}

export function markStartAsked(userId: string) {
  AsyncStorage.setItem(askedKey(userId), '1').catch(() => {});
}

/** Bitte ans Fenster mit der Krabbe, das der Kalender einmal auf der Seite hält (`AskStart`) */
const askers = new Set<() => void>();
export function askForStart() {
  askers.forEach((a) => a());
}
export function onAskForStart(listener: () => void): () => void {
  askers.add(listener);
  return () => {
    askers.delete(listener);
  };
}

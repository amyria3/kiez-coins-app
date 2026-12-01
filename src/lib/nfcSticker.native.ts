import { Platform } from 'react-native';
import NfcManager, { Ndef, NdefStatus, NfcError, NfcTech } from 'react-native-nfc-manager';

import type { StickerResult, StickerTexts } from './nfcSticker';

export type { StickerResult, StickerTexts } from './nfcSticker';

/**
 * NFC-Sticker aus der App beschreiben (Daria, 2026-12-01): ein URI-Datensatz mit dem Link der Visitenkarte, über
 * react-native-nfc-manager (Android und iPhone ab 7, Core NFC). Im Web steht dieselbe Schnittstelle in nfcSticker.ts.
 * Braucht einen nativen Build: in Expo Go und in alten Builds ohne das Modul meldet `stickerWritable` false, dann
 * zeigt die App die Anleitung für NFC Tools.
 */
let started: Promise<boolean> | null = null;
function start(): Promise<boolean> {
  started ??= NfcManager.isSupported()
    .then((ok) => (ok ? NfcManager.start().then(() => true) : false))
    .catch(() => false);
  return started;
}

export async function stickerWritable(): Promise<boolean> {
  return start();
}

/** Android: NFC ist im Gerät, aber ausgeschaltet. iPhone kennt keinen Schalter. */
export async function stickerRadioOff(): Promise<boolean> {
  if (Platform.OS !== 'android' || !(await start())) return false;
  return NfcManager.isEnabled().then((on) => !on, () => false);
}

export async function openStickerSettings(): Promise<void> {
  if (Platform.OS === 'android') await NfcManager.goToNfcSetting().catch(() => false);
}

export async function writeSticker(url: string, texts: StickerTexts): Promise<StickerResult> {
  if (!(await start())) return 'unsupported';
  if (await stickerRadioOff()) return 'off';
  const bytes = Ndef.encodeMessage([Ndef.uriRecord(url)]);
  let result: StickerResult = 'error';
  try {
    // iPhone zeigt das Fenster des Systems mit diesem Text; Android wartet ohne Fenster, die App zeigt den Hinweis
    await NfcManager.requestTechnology(NfcTech.Ndef, { alertMessage: texts.hold });
    const { status, capacity } = await NfcManager.ndefHandler.getNdefStatus();
    if (status === NdefStatus.ReadOnly) result = 'readOnly';
    else if (status === NdefStatus.NotSupported) result = 'notNdef';
    else if (capacity && capacity < bytes.length) result = 'tooSmall';
    else {
      await NfcManager.ndefHandler.writeNdefMessage(bytes);
      result = 'ok';
    }
  } catch (error) {
    result = error instanceof NfcError.UserCancel ? 'cancel' : 'error';
  } finally {
    if (Platform.OS === 'ios') {
      if (result === 'ok') await NfcManager.setAlertMessageIOS(texts.done).catch(() => {});
      else if (result !== 'cancel') await NfcManager.invalidateSessionWithErrorIOS(texts.failed).catch(() => {});
    }
    await NfcManager.cancelTechnologyRequest().catch(() => {});
  }
  return result;
}

/** Warten abbrechen (Android; auf dem iPhone hat das Fenster des Systems einen eigenen Knopf) */
export async function cancelSticker(): Promise<void> {
  await NfcManager.cancelTechnologyRequest().catch(() => {});
}

import { useEffect, useState } from 'react';
import { Platform, StyleSheet } from 'react-native';
import * as Linking from 'expo-linking';

import { CROSSPOST_PLATFORMS, crosspostLink, crosspostTargets, DELETE_BY_HAND, type LivePlatform } from '../data/crosspost';
import { joinList } from '../data/daySummary';
import { t } from '../data/texts';
import { themed, color, space, text } from '../theme/tokens';
import { Button } from './Button';
import { SwitchRow } from './Form';
import { Dialog } from './Dialog';
import { Text } from './T';

/**
 * Rückfrage beim Löschen und Wiederherstellen weitergeposteter Posts (Daria, 05.11.2026): pro Plattform ein Schalter,
 * alle vorausgewählt wie beim Posten. Der Text darüber nennt die gewählten Plattformen und ändert sich mit den Schaltern.
 * Läuft auf allen Plattformen (anders als `Alert.alert`, das keine Schalter kann).
 */
type Request = {
  kind: 'delete' | 'restore';
  platforms: LivePlatform[];
  /** Beim Löschen: für den Link zum Selbst-Löschen auf Instagram (DELETE_BY_HAND) */
  challengeId?: string;
  resolve: (selected: LivePlatform[] | null) => void;
};

let show: ((request: Request) => void) | undefined;

/**
 * Gibt die gewählten Plattformen zurück, `null` bei „Abbrechen“. Beim Löschen sind Plattformen, auf denen die Person
 * selbst löschen muss (Instagram), nie dabei; der Dialog nennt sie mit Link zum Beitrag.
 */
export function askCrosspost(kind: Request['kind'], platforms: LivePlatform[], challengeId?: string): Promise<LivePlatform[] | null> {
  return new Promise((resolve) => {
    if (show) show({ kind, platforms, challengeId, resolve });
    else resolve(kind === 'delete' ? platforms.filter((p) => !DELETE_BY_HAND.includes(p)) : platforms);
  });
}

/**
 * Vor dem Wiederherstellen: Wurde der Post beim Löschen auch auf anderen Plattformen gelöscht, fragt der Dialog,
 * wo er wieder gepostet wird. Gibt die Auswahl zurück ([] ohne Weiterposts), `null` bei „Abbrechen“.
 */
export async function restoreWithChoice(challengeId: string): Promise<LivePlatform[] | null> {
  const targets = await crosspostTargets(challengeId, 'restore');
  return targets.length ? askCrosspost('restore', targets) : [];
}

const label = (p: LivePlatform) => CROSSPOST_PLATFORMS.find((x) => x.key === p)?.label ?? p;
/** „BlueSky, Mastodon und Facebook“ (vorher ohne Komma und, übersetzt, ohne Leerzeichen: „BlueSkyandMastodon“) */
const list = (platforms: LivePlatform[]) => joinList(platforms.map(label), t);

const open = (url: string) => (Platform.OS === 'web' ? window.open(url, '_blank', 'noopener') : Linking.openURL(url));

/** Einmal im Root-Layout einbinden. */
export function CrosspostDialogHost() {
  const [request, setRequest] = useState<Request>();
  const [selected, setSelected] = useState<LivePlatform[]>([]);
  // Instagram beim Löschen: Adresse des Beitrags zum Selbst-Löschen
  const [handLink, setHandLink] = useState<string>();

  useEffect(() => {
    show = (r) => {
      const byHand = r.kind === 'delete' ? r.platforms.filter((p) => DELETE_BY_HAND.includes(p)) : [];
      setSelected(r.platforms.filter((p) => !byHand.includes(p)));
      setHandLink(undefined);
      if (byHand.length && r.challengeId) crosspostLink(r.challengeId, byHand[0]).then(setHandLink);
      setRequest(r);
    };
    return () => {
      show = undefined;
    };
  }, []);

  if (!request) return null;
  const close = (result: LivePlatform[] | null) => {
    setRequest(undefined);
    request.resolve(result);
  };
  const isDelete = request.kind === 'delete';
  const byHand = isDelete ? request.platforms.filter((p) => DELETE_BY_HAND.includes(p)) : [];
  const switchable = request.platforms.filter((p) => !byHand.includes(p));
  const message = isDelete
    ? selected.length
      ? t('Die Challenge verschwindet aus dem Feed und wird auch auf {platforms} gelöscht.', { platforms: list(selected) })
      : t('Die Challenge verschwindet aus dem Feed. Auf anderen Plattformen bleibt sie stehen.')
    : selected.length
      ? t('Die Challenge kommt zurück in den Feed und wird wieder auf {platforms} gepostet.', { platforms: list(selected) })
      : t('Die Challenge kommt zurück in den Feed, nur in KiezCoins.');

  return (
    <Dialog
      title={isDelete ? 'Challenge löschen?' : 'Challenge wiederherstellen?'}
      message={message}
      messageNoTranslate
      onDismiss={() => close(null)}
      buttons={
        <>
          <Button
            label={isDelete ? 'Löschen' : 'Wiederherstellen'}
            variant={isDelete ? 'danger' : 'primary'}
            onPress={() => close(selected)}
          />
          <Button label="Abbrechen" variant="ghost" onPress={() => close(null)} />
        </>
      }
    >
          {switchable.length ? (
            <Text style={[text.caption, styles.message, styles.section]}>
              {isDelete ? 'Auch löschen auf' : 'Wieder posten auf'}
            </Text>
          ) : null}
          {switchable.map((p) => (
            <SwitchRow
              key={p}
              label={label(p)}
              noTranslate
              value={selected.includes(p)}
              onValueChange={(on) => setSelected((s) => (on ? [...s.filter((x) => x !== p), p] : s.filter((x) => x !== p)))}
              style={styles.row}
            />
          ))}
          {byHand.length ? (
            <>
              <Text noTranslate style={[text.caption, styles.message, styles.section]}>
                {t('Auf {platforms} löscht KiezCoins nicht, das lässt {platforms} nicht zu. Lösch den Beitrag dort selbst.', {
                  platforms: list(byHand),
                })}
              </Text>
              {handLink ? (
                <Button
                  label={t('Beitrag auf {platform} öffnen', { platform: label(byHand[0]) })}
                  variant="secondary"
                  onPress={() => open(handLink)}
                />
              ) : null}
            </>
          ) : null}
    </Dialog>
  );
}

const styles = themed(() => StyleSheet.create({
  message: { color: color.text.secondary },
  section: { marginTop: space[8] },
  // Zeile ist SwitchRow, im Dialog ohne Polster
  row: { paddingVertical: 0 },
}));

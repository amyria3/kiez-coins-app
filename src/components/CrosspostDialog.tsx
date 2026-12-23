import { useEffect, useState } from 'react';
import { Platform, StyleSheet } from 'react-native';
import * as Linking from 'expo-linking';

import { CROSSPOST_PLATFORMS, crosspostLink, crosspostTargets, DELETE_BY_HAND, type LivePlatform } from '../data/crosspost';
import { joinList } from '../data/daySummary';
import { isPostOnly, type Challenge } from '../data/types';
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
/**
 * Wie das Ding heißt, das gelöscht oder wiederhergestellt wird (2026-12-22): Ein Post ist ein Post, ein Rätsel ein
 * Rätsel, nur eine Aufgabe ist eine Challenge. Natürliches Deutsch mit Artikel, darum ganze Sätze je Art.
 */
export type Item = Pick<Challenge, 'id' | 'type' | 'riddle'>;
type Noun = 'post' | 'riddle' | 'challenge';
export const nounOf = (c: Pick<Challenge, 'type' | 'riddle'>): Noun => (c.riddle ? 'riddle' : isPostOnly(c.type) ? 'post' : 'challenge');

export const DELETE_TITLE: Record<Noun, string> = {
  post: 'Post löschen?',
  riddle: 'Rätsel löschen?',
  challenge: 'Challenge löschen?',
};
/** Löschen ohne Weiterposts */
export const DELETE_TEXT: Record<Noun, string> = {
  post: 'Der Post verschwindet aus dem Feed.',
  riddle: 'Das Rätsel verschwindet aus dem Feed.',
  challenge: 'Die Challenge verschwindet aus dem Feed.',
};
const RESTORE_TITLE: Record<Noun, string> = {
  post: 'Post wiederherstellen?',
  riddle: 'Rätsel wiederherstellen?',
  challenge: 'Challenge wiederherstellen?',
};
const DELETE_ALSO: Record<Noun, string> = {
  post: 'Der Post verschwindet aus dem Feed und wird auch auf {platforms} gelöscht.',
  riddle: 'Das Rätsel verschwindet aus dem Feed und wird auch auf {platforms} gelöscht.',
  challenge: 'Die Challenge verschwindet aus dem Feed und wird auch auf {platforms} gelöscht.',
};
const DELETE_ONLY: Record<Noun, string> = {
  post: 'Der Post verschwindet aus dem Feed. Auf anderen Plattformen bleibt er stehen.',
  riddle: 'Das Rätsel verschwindet aus dem Feed. Auf anderen Plattformen bleibt es stehen.',
  challenge: 'Die Challenge verschwindet aus dem Feed. Auf anderen Plattformen bleibt sie stehen.',
};
const RESTORE_ALSO: Record<Noun, string> = {
  post: 'Der Post kommt zurück in den Feed und wird wieder auf {platforms} gepostet.',
  riddle: 'Das Rätsel kommt zurück in den Feed und wird wieder auf {platforms} gepostet.',
  challenge: 'Die Challenge kommt zurück in den Feed und wird wieder auf {platforms} gepostet.',
};
const RESTORE_ONLY: Record<Noun, string> = {
  post: 'Der Post kommt zurück in den Feed, nur in KiezCoins.',
  riddle: 'Das Rätsel kommt zurück in den Feed, nur in KiezCoins.',
  challenge: 'Die Challenge kommt zurück in den Feed, nur in KiezCoins.',
};

type Request = {
  kind: 'delete' | 'restore';
  platforms: LivePlatform[];
  item: Item;
  resolve: (selected: LivePlatform[] | null) => void;
};

let show: ((request: Request) => void) | undefined;

/**
 * Gibt die gewählten Plattformen zurück, `null` bei „Abbrechen“. Beim Löschen sind Plattformen, auf denen die Person
 * selbst löschen muss (Instagram), nie dabei; der Dialog nennt sie mit Link zum Beitrag.
 */
export function askCrosspost(kind: Request['kind'], platforms: LivePlatform[], item: Item): Promise<LivePlatform[] | null> {
  return new Promise((resolve) => {
    if (show) show({ kind, platforms, item, resolve });
    else resolve(kind === 'delete' ? platforms.filter((p) => !DELETE_BY_HAND.includes(p)) : platforms);
  });
}

/**
 * Vor dem Wiederherstellen: Wurde der Post beim Löschen auch auf anderen Plattformen gelöscht, fragt der Dialog,
 * wo er wieder gepostet wird. Gibt die Auswahl zurück ([] ohne Weiterposts), `null` bei „Abbrechen“.
 */
export async function restoreWithChoice(item: Item): Promise<LivePlatform[] | null> {
  const targets = await crosspostTargets(item.id, 'restore');
  return targets.length ? askCrosspost('restore', targets, item) : [];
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
      if (byHand.length) crosspostLink(r.item.id, byHand[0]).then(setHandLink);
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
  const noun = nounOf(request.item);
  const message = isDelete
    ? selected.length
      ? t(DELETE_ALSO[noun], { platforms: list(selected) })
      : t(DELETE_ONLY[noun])
    : selected.length
      ? t(RESTORE_ALSO[noun], { platforms: list(selected) })
      : t(RESTORE_ONLY[noun]);

  return (
    <Dialog
      title={isDelete ? DELETE_TITLE[noun] : RESTORE_TITLE[noun]}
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
                {t('KiezCoins kann den Beitrag auf {platforms} nicht löschen, weil {platforms} das nicht zulässt. Lösche den Beitrag dort selbst.', {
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

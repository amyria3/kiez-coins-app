import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './T';

import { formatBountyShort, formatRemainingShort } from '../data/format';
import { Icon } from './icons/Icon';
import type { Challenge, ChallengeStatus } from '../data/types';
import { useStore } from '../data/store';
import { themed, color, font, radius, space, stroke, text } from '../theme/tokens';
import { appLook } from '../theme/look';

import { CoinsIcon } from './icons/Brand';
import { t, tAbout } from '../data/texts';

/**
 * Badge-Prinzip im Kiez-Look (Daria, 2026-11-05): Pille, innen 8 seitlich, 4 oben, 6 unten.
 * Seit 2026-11-05 sind alle Tags getönt: zarte Fläche in der Statusfarbe (16 %), Schrift in der vollen Farbe.
 * `filled` ist damit nur noch Doku, welche Status gerade etwas laufen haben.
 * Im Fashionable Look bleibt die getönte Fläche.
 */
const statusStyles: Record<ChallengeStatus, { label: string; tint: string; filled?: boolean }> = themed(() => ({
  draft: { label: 'Entwurf', tint: color.text.secondary },
  open: { label: 'Offen', tint: color.accent.confirmation },
  accepted: { label: 'Angenommen', tint: color.accent.primary, filled: true },
  reported: { label: 'Yey, erledigt!', tint: color.accent.confirmation },
  confirmed: { label: 'Bestätigt', tint: color.accent.confirmation },
  rejected: { label: 'Abgelehnt', tint: color.text.secondary },
  payment_open: { label: 'Zahlung offen', tint: color.accent.signal },
  paid_marked: { label: 'Als bezahlt markiert', tint: color.accent.primary, filled: true },
  paid: { label: 'Bezahlt', tint: color.accent.confirmation },
  closed: { label: 'Geschlossen', tint: color.text.secondary },
  deleted: { label: 'Gelöscht', tint: color.accent.signal },
}));

// Posts ohne Aufgabe: Herzfarbe im Kiez-Look, in Mono Tinte, weil Rot dort wie ein Fehler wirkt (Daria, 2026-11-28)
const postTint = () => (appLook.isMono ? color.text.primary : color.accent.affection);

/** Deckende Mischung zweier Farben „#RRGGBB“: `share` Anteil von `a` auf `b` */
function mixHex(a: string, b: string, share: number): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const mixed = [0, 1, 2].map((i) => Math.round(ch(a, i) * share + ch(b, i) * (1 - share)));
  return `#${mixed.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** Fläche, Rand und Schriftfarbe eines Badges nach dem Badge-Prinzip */
function badgeLook(tint: string) {

  // Getönt (Daria, 2026-11-05, Variante B): zarte Fläche in der Statusfarbe, Schrift in der vollen Farbe, kein Rand.
  // Kiez: deckend aus Statusfarbe und Grund gemischt. Durchscheinend mischte sich die Farbe mit der Karte darunter
  // und wurde trüb (Daria, 2026-11-28: „ein bisschen schmutzig“).
  if (!appLook.isLight) return { box: { backgroundColor: mixHex(tint, color.bg.screen, 0.24), borderColor: 'transparent' }, ink: tint };
  return { box: { backgroundColor: `${tint}29`, borderColor: 'transparent' }, ink: tint };
}

/**
 * Wer den Status ausgelöst hat (Daria, 27.10.2026): Mit Person liest sich das Badge als Satz,
 * „@Sof » hat angenommen“. Annehmen und erledigt melden die Annehmenden; bestätigen, ablehnen
 * und bezahlen die Ersteller:innen. Entwurf, offen, Zahlung offen, geschlossen und gelöscht zeigen keinen Namen.
 * Der Doppelpfeil » zeigt in Leserichtung; auf Arabisch und Hebräisch spiegelt ihn die Schrift von selbst.
 */
const statusActor: Partial<Record<ChallengeStatus, { role: 'assignee' | 'author'; phrase: string }>> = {
  accepted: { role: 'assignee', phrase: 'hat angenommen' },
  reported: { role: 'assignee', phrase: "hat's erledigt!" },
  confirmed: { role: 'author', phrase: 'hat bestätigt' },
  rejected: { role: 'author', phrase: 'hat abgelehnt' },
  paid_marked: { role: 'author', phrase: 'hat als bezahlt markiert' },
  paid: { role: 'author', phrase: 'hat bezahlt' },
};

/**
 * Figma „StatusBadge“, nach dem Badge-Prinzip oben (Kiez-Look: Fläche oder Kontur).
 * „Offen“ (grün) erscheint nur in der Vorschau beim Erstellen (`showOpen`), sonst ist offen der Normalfall (Daria, 22.10.2026).
 */
export function StatusBadge({
  status,
  showOpen,
  photo,
  beforeAfter,
  challenge,
  textOnly,
  riddle,
}: {
  status: ChallengeStatus;
  /** Mit Challenge zeigt das Badge den Decknamen der Person, die den Status ausgelöst hat. */
  challenge?: Challenge;
  showOpen?: boolean;
  photo?: boolean;
  /** Vorher-Nachher: eigenes Badge wie beim Bild */
  beforeAfter?: boolean;
  /** Post nur mit Text (Daria, 07.11.2026) */
  textOnly?: boolean;
  /** Rätsel ohne gespeicherten Post, z. B. in der Vorschau; sonst gilt `challenge.riddle` */
  riddle?: boolean;
}) {
  // Nur ein Bild oder Vorher-Nachher, keine Aufgabe: eigenes Badge, solange es online ist
  const postOnly = (photo || beforeAfter) && (status === 'open' || status === 'draft');
  const { label, tint } = postOnly
    ? { label: beforeAfter ? 'Me-Challenge' : riddle || challenge?.riddle ? 'Rätsel' : textOnly ? 'Nur Text' : 'Nur ein Bild', tint: postTint() }
    : statusStyles[status];
  const look = badgeLook(tint);
  const { users } = useStore();
  const by = postOnly ? undefined : statusActor[status];
  const actorId = by?.role === 'assignee' ? challenge?.assigneeId : by?.role === 'author' ? challenge?.authorId : undefined;
  const actor = actorId ? users.find((u) => u.id === actorId) : undefined;
  if (status === 'open' && !showOpen && !postOnly) return null;
  return (
    <View style={[styles.status, look.box]}>
      {actor && by ? (
        // Zwei Texte in einer Zeile: Ein langer Deckname kürzt mit „…“, der Status dahinter bleibt ganz lesbar
        // (2026-11-28, vorher verschwand „» hat bestätigt“ hinter dem Namen oder brach auf drei Zeilen um)
        <View style={styles.actorRow}>
          {/* Isoliert links nach rechts, damit das @ auch auf Arabisch und Hebräisch vor dem Namen bleibt */}
          <Text noTranslate style={[text.caption, styles.actorName, { color: look.ink }]} numberOfLines={1}>
            {`\u2066@${actor.name}\u2069`}
          </Text>
          <Text noTranslate style={[text.caption, styles.actorPhrase, { color: look.ink }]} numberOfLines={1}>
            {`» ${tAbout(actor, by.phrase)}`}
          </Text>
        </View>
      ) : (
        <Text style={[text.caption, { color: look.ink }]} numberOfLines={1}>
          {label}
        </Text>
      )}
    </View>
  );
}

/** Restzeit als Badge, nicht tippbar: Uhr und „Noch 6 Tage 23 Std.“ (Daria, 22.10.2026) */
export function DeadlineBadge({ deadline }: { deadline: string }) {
  return (
    <View style={[styles.status, styles.deadline, { borderColor: color.text.secondary }]} accessible>
      <Icon name="clock-filled" size={11} color={color.text.secondary} />
      <Text style={[text.caption, { color: color.text.primary }]} numberOfLines={1}>
        {formatRemainingShort(deadline)}
      </Text>
    </View>
  );
}

/**
 * Figma „BountyBadge“, Anzeige „15,-“.
 * Die Handschrift „BROWN NOW TWO“ ist noch nicht eingebunden (Lizenz für Apps offen), bis dahin Inter.
 */
export function BountyBadge({ amount, small }: { amount: number; small?: boolean }) {
  return (
    <View style={styles.bounty} accessible accessibilityLabel={t('Coins: {amount} Euro', { amount })}>
      <CoinsIcon height={small ? 22 : 26} />
      <Text style={[styles.bountyText, small ? styles.bountyTextSmall : null]}>{formatBountyShort(amount)}</Text>
    </View>
  );
}

/**
 * Belohnung einer erledigten Challenge (Daria, 2026-11-09): Haken statt Kristall oder Münze, ohne Verlauf und ohne
 * Bewegung, nur in den Weiß- und Grautönen der App, etwas kleiner als die Belohnung einer offenen Challenge.
 * Gilt für Edensteine und Coins, im Feed und im Detail.
 */
export function DoneReward({ value, label, accessibilityLabel }: { value: string; label?: string; accessibilityLabel: string }) {
  return (
    <View style={styles.done} accessible accessibilityLabel={accessibilityLabel}>
      <Icon name="check" size={14} color={color.text.primary} />
      {label ? <Text style={styles.doneLabel}>{label}</Text> : null}
      <Text style={styles.doneText}>{value}</Text>
    </View>
  );
}

/**
 * Marke für Beiträge aus einem Testkonto (Daria, 27.10.2026). Steht neben dem Decknamen,
 * nicht tippbar, wie ein Status getönt.
 */
export function TestAccountBadge() {
  return (
    <View style={[styles.status, styles.test, badgeLook(color.text.secondary).box]} accessible>
      <Text style={[text.caption, { color: color.text.secondary }]} numberOfLines={1}>
        Testaccount
      </Text>
    </View>
  );
}

/** Marke „Nicht teilbar“ (Daria, 15.11.2026 als „Sehr privat“; seit 2026-12-09 heißt der Schalter „Teilen erlauben“), in der Vorschau beim Erstellen und in „Meine Posts“. Getönt wie ein Status. */
export function VeryPrivateBadge() {
  return <SettingBadge label="Nicht teilbar" />;
}

/** Marke „Link an“ (Daria, 15.11.2026): Der Post lässt sich teilen, Gegenstück zu „Nicht teilbar“ in „Meine Posts“ */
export function LinkOnBadge() {
  return <SettingBadge label="Link an" />;
}

function SettingBadge({ label }: { label: string }) {
  return (
    <View style={[styles.status, styles.test, badgeLook(color.text.secondary).box]} accessible>
      <Text style={[text.caption, { color: color.text.secondary }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** Deckname mit Marke „Testaccount“ dahinter, wenn die Person ein Testkonto nutzt. */
export function NameWithTestMark({ test, children }: { test?: boolean; children: ReactNode }) {
  if (!test) return <>{children}</>;
  return (
    <View style={styles.nameRow}>
      <View style={styles.nameShrink}>{children}</View>
      <TestAccountBadge />
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  test: { alignSelf: 'auto', flexShrink: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space[6] },
  nameShrink: { flexShrink: 1, minWidth: 0 },
  status: {
    // Darf schmaler werden, dann kürzt der Text mit „…“ statt über den Rand zu ragen
    flexShrink: 1,
    borderRadius: radius.full,
    paddingHorizontal: space[8],
    paddingTop: space[4],
    paddingBottom: space[6],
    borderWidth: stroke.thin,
    borderColor: 'transparent',
    alignSelf: 'center',
  },
  actorRow: { flexDirection: 'row', alignItems: 'baseline', gap: space[4] },
  actorName: { fontFamily: font.semiBold, flexShrink: 1 },
  actorPhrase: { flexShrink: 0 },
  deadline: { flexDirection: 'row', alignItems: 'center', gap: space[6], alignSelf: 'flex-start' },
  bounty: { flexDirection: 'row', alignItems: 'center', gap: space[6] },
  bountyText: { ...text.metricSm, color: color.accent.signal },
  bountyTextSmall: { ...text.metricXs },
  done: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  doneLabel: { ...text.meta, color: color.text.secondary },
  doneText: { ...text.metricXs, color: color.text.primary, fontVariant: ['tabular-nums'] },
}));

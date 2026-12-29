import { t } from '@kiezcoins/sprache/texts';

/**
 * Abzeichen am Avatar (Daria, 2026-10-31). Die Datenbank vergibt sie (Migration 20261101000100_abzeichen.sql),
 * die App fragt mit `check_my_badges()` nach und zeigt am Avatar das ausgewählte, sonst das zuletzt erhaltene.
 */
export type BadgeKind = 'pionier' | 'lotse' | 'anfuehrer' | 'seebaer' | 'macher';

export type BadgeMeta = {
  kind: BadgeKind;
  name: string;
  /** Kachelfarbe */
  color: string;
  /** Bedingung im Konto, z. B. bei offenen Abzeichen */
  rule: string;
  /** Was im Profil unter dem Namen steht */
  earned: string;
  /** Sprechblase von Cat The Käptn beim Erhalt */
  kater: string;
  /** Warum die Aufgabe wichtig ist, im Detail des Abzeichens (Daria, 2026-11-02) */
  why: string;
};

// Reihenfolge im Konto
export const BADGES: BadgeMeta[] = [
  {
    kind: 'pionier',
    name: 'Pionier:in',
    color: '#F2C94C',
    rule: 'Unter den ersten 200 an Bord',
    earned: 'Unter den ersten 200 an Bord',
    kater: 'Land in Sicht! Du warst eine:r der Ersten. Das Fernrohr gehört jetzt Dir.',
    why: 'Die Ersten machen den Kiez lebendig, bevor er voll ist. Wer früh an Bord kommt, gibt allen danach einen Grund, mitzumachen.',
  },
  {
    kind: 'lotse',
    name: 'Lots:in',
    color: '#93F4A7',
    rule: 'Hole 5 Menschen an Bord, die mitmachen',
    earned: '5 Menschen an Bord geholt',
    kater: 'Deine Flaschenposten sind angekommen. 5 Leute machen mit, weil Du sie eingeladen hast.',
    why: 'Nachbarschaft wächst über Menschen, die sich kennen. Jede Einladung holt jemanden an Bord, der mit anpackt, und Dein Kiez wird größer.',
  },
  {
    kind: 'anfuehrer',
    name: 'Anführer:in',
    color: '#7E94FF',
    rule: 'Hole 5 Menschen an Bord und gründe eine Gruppe',
    earned: '5 Menschen an Bord geholt, eine Gruppe gegründet',
    kater: 'Du hast eine Crew zusammengestellt und hältst das Steuer. Käpt’n-Material, ich sag’s ja.',
    why: 'Eine Gruppe macht aus Einzelnen eine Crew. Ihr plant gemeinsam, teilt Aufgaben und bleibt dran, auch wenn eine:r mal keine Zeit hat.',
  },
  {
    kind: 'seebaer',
    name: 'Seebär:in',
    color: '#FFAD7E',
    rule: 'Poste 50 Mal, höchstens 3 Posts am Tag zählen',
    earned: '50 Posts',
    kater: '50 Posts! Du bist hier fest vor Anker. Ohne Dich wäre der Feed ziemlich leer.',
    why: 'Posts halten den Feed am Leben. Jeder zeigt Deinen Nachbar:innen, was im Kiez passiert, und macht ihnen Mut, selbst etwas zu teilen. Drei am Tag zählen, damit es auf Dauer ankommt.',
  },
  {
    kind: 'macher',
    name: 'Macher:in',
    color: '#FFB2E5',
    rule: 'Erledige 15 We-Challenges',
    earned: '15 We-Challenges erledigt',
    kater: '15 We-Challenges geschafft. Du redest nicht lange, Du packst an. We can do it!',
    why: 'We-Challenges lösen echte Aufgaben im Kiez. Jede erledigte zeigt, dass Nachbarschaft funktioniert, und macht die nächste leichter.',
  },
];

export const badgeMeta = (kind: BadgeKind) => BADGES.find((b) => b.kind === kind)!;

/** Name mit Nummer in der gewählten Sprache, z. B. „Pionier:in #7“ */
export const badgeTitle = (kind: BadgeKind, number?: number | null) =>
  kind === 'pionier' && number ? `${t(badgeMeta(kind).name)} #${number}` : t(badgeMeta(kind).name);

export type AvatarBadge = { badge: BadgeKind; number?: number | null };

/**
 * Privatheit an einer Stelle (Daria, 03.12.2026: „eine konsistente Kommunikation von Privatheit“, „per 1 Wort sehen,
 * wo meine Daten sind und von wem sie gelesen werden können“). Alle Wörter für Stufen, Reichweiten, die Warnung vor
 * Suchmaschinen und den Satz „Du siehst …, weil …“ kommen von hier. Grundlage ist das Regel-Dokument „Modell: Gruppe,
 * Schaufenster, Visitenkarte“ (S4, S6, S7a, K2, K4; V11 bis V11c sind seit 09.12.2026 überholt: Karten nur per Link). Neue Texte zur Sichtbarkeit gehören hierher, nicht
 * in die Seiten, damit nie die Frage aufkommt, wieso es hier anders heißt als dort.
 *
 * Reine Logik ohne React Native, getestet in tests/privacy.test.ts. Übersetzt wird beim Anzeigen mit t().
 */

/** Stufe eines Dings: drei für Schaufenster und Gruppe (Gruppe nie 'public'), 'card' für jede Personenkarte */
export type PrivacyLevel = 'public' | 'invite' | 'hidden' | 'card';

/**
 * Das eine Wort am Namen (Daria, 03.12.2026). Karten haben keine Stufe: Sie sind ausschließlich über ihren Link
 * erreichbar (Maria, 09.12.2026, Entscheidungszweig Z1).
 */
export const LEVEL_WORD: Record<PrivacyLevel, string> = {
  public: 'Demokratisch',
  invite: 'Etwas exklusiver',
  hidden: 'Konspirativ',
  card: 'Nur per Link',
};

/** Erklärsatz je Stufe des Schaufensters, unter der Auswahl und im FAQ (Daria, 02.12.2026, S4) */
export const SHOWCASE_LEVEL_TEXT: Record<'public' | 'invite' | 'hidden', string> = {
  public: 'Alle sehen Deine Posts und Termine, in der App und auf Deiner Seite im Web.',
  invite: 'Alle sehen Name, Logo und Kurztext, in KiezCoins und im Web. Wer folgen möchte, stellt eine Anfrage. Nur Mitglieder der Gruppe und angenommene Follower:innen des Schaufensters sehen Adresse, Angaben, Posts und Termine. Ist die Digitale Visitenkarte eingeschaltet, sehen auch alle, die ihren Link oder QR-Code öffnen, die Angaben, die nicht ausgeblendet sind.',
  hidden: 'Niemand findet Dein Schaufenster. Nur Mitglieder der Gruppe und eingeladene Follower:innen des Schaufensters sehen es.',
};

/**
 * Erklärsatz je Stufe für ein bestimmtes Schaufenster, mit dem Namen der Gruppe (Daria, 07.12.2026: „Ja immer mit
 * Namen“). Für die Hinweise auf der Schaufensterseite und unter „Schaufenster bearbeiten“; das FAQ nimmt den Satz ohne
 * Namen.
 */
export function showcaseLevelText(level: 'public' | 'invite' | 'hidden', name: string, tr: Translate = fill): string {
  return tr(SHOWCASE_LEVEL_TEXT[level].replace(/Mitglieder der Gruppe(?! \{name\})/g, 'Mitglieder der Gruppe {name}'), { name });
}

/** Erklärsatz je Stufe der Gruppe (Daria, 02.12.2026, K2); „Demokratisch“ gibt es für Gruppen nicht */
export const GROUP_LEVEL_TEXT: Record<'invite' | 'hidden', string> = {
  hidden: 'Nur die Mitglieder sehen die Gruppe. Neue Mitglieder treten mit Code, Link, QR-Code oder Einladung bei.',
  invite:
    'Alle in KiezCoins sehen Name, Motto und Zahl der Mitglieder. Wer beitreten möchte, stellt eine Anfrage, und Du nimmst sie an oder lehnst sie ab. Mit Code, Link oder Einladung tritt man ohne Anfrage bei. Mitglieder können ihre Digitale Visitenkarte mit der Gruppe verbinden.',
};

/** Erklärsatz zur Karte (Maria, 09.12.2026: „ausschließlich per Link, und sicher“) */
export const CARD_LEVEL_TEXT =
  'Deine Digitale Visitenkarte sieht nur, wer den Link zur Digitalen Visitenkarte von Dir bekommt: als QR-Code, Link oder Mail. Der Link gilt, solange Deine Digitale Visitenkarte eingeschaltet ist. Angaben, die Du ausblendest, zeigt er nur in den ersten 2 Stunden nach dem Teilen und nur auf dem Gerät, das ihn zuerst öffnet. Sie steht in keiner Suche von KiezCoins und ist für Google und andere Suchmaschinen als „nicht aufnehmen“ markiert.';

/** Reichweite einer einzelnen Angabe, als Hinweis unter dem Feld */
/** Hinweise mit `{name}` bekommen den Namen der Gruppe (Daria, 07.12.2026: „Ja immer mit Namen“) */
// Immer „Sichtbar für …“ vorn (Daria, 07.12.2026: „Sichtbar für alle und von überall, auch im Web.“): erst was, dann für
// wen. „Für alle sichtbar“ klang wie übersetzt.
/**
 * Hinweise auf der Digitalen Visitenkarte, wenn ihr Link nicht mehr alles zeigt (Maria Arkadieff, 09.12.2026): älter
 * als 2 Std. oder zuerst auf einem anderen Gerät geöffnet (Migration 20261209000900). Sie sagen nicht, ob etwas fehlt,
 * nur warum etwas fehlen kann.
 */
export const STALE_CARD_LINK =
  'Dieser Link zur Digitalen Visitenkarte ist älter als 2 Std. Möglicherweise sind einige Angaben nur mit einem ganz frischen Link erreichbar.';
export const OTHER_DEVICE_CARD_LINK =
  'Dieser Link zur Digitalen Visitenkarte wurde zuerst auf einem anderen Gerät geöffnet. Möglicherweise sind einige Angaben nur dort erreichbar.';
/**
 * Hinweis auf dem ersten Gerät in den 2 Std., wenn es dadurch mehr sieht als später oder auf anderen Geräten (Maria
 * Arkadieff, 2026-12-09, Wortlaut von ihr). Nicht für Rollen, die ohnehin alles sehen.
 */
export const FIRST_DEVICE_CARD_LINK =
  'Einige Angaben auf dieser Visitenkarte sind temporär und nur auf diesem Gerät sichtbar. Speichere sie in Deinen Kontakten. Wenn Du sie weiter verschickst oder später öffnest, werden diese sensiblen Angaben nicht mehr zu sehen sein.';

export const REACH = {
  /** Angabe ist öffentlich, auch im Web und für Suchmaschinen */
  web: 'Sichtbar für alle und von überall, auch im Web',
  /** Angabe einer Karte: dauerhaft für alle, die sie über ihren Link öffnen; zugleich Beschriftung des Schalters */
  card: 'Sichtbar für alle, die Deine Digitale Visitenkarte öffnen, auch über einen Link zur Digitalen Visitenkarte, der älter als 2 Std. ist',
  /** Ausgeblendete Angabe eines Schaufensters, auf jeder Stufe (S7a, O8; Daria, 07.12.2026: „Nur für Mitglieder der Gruppe sichtbar“) */
  group: 'Sichtbar nur für Mitglieder der Gruppe {name}',
  /** Ausgeblendete Angabe eines Schaufensters oder einer Karte mit Bezug: Mitglieder der Gruppe sehen sie immer, der Link
   * zur Digitalen Visitenkarte 2 Std. nach dem Teilen auf dem Gerät, das ihn zuerst öffnet (K4; Maria, 09.12.2026:
   * „Gruppenmitglieder sehen, was auf der Karte steht, wie beim Schaufenster“, „persönliche Weitergabe“) */
  groupAndLink: 'Sichtbar nur für Mitglieder der Gruppe {name} und in den ersten 2 Std. auf dem Gerät, das den Link zur Digitalen Visitenkarte zuerst öffnet',
  /** Ausgeblendete Angabe einer Personenkarte (O4): nur in den 2 Stunden nach dem Teilen, nur auf dem ersten Gerät
   * (Maria, 09.12.2026) */
  shareLink: 'Sichtbar nur in den ersten 2 Std. auf dem Gerät, das den Link zur Digitalen Visitenkarte zuerst öffnet',
  /** Schaufenster offline: nur die Gruppe sieht etwas */
  offline: 'Gerade sichtbar nur für Mitglieder der Gruppe {name}',
  /** „Etwas exklusiver“: Name, Bild und Kurztext, auch für Gäste im Web, ohne Suchmaschinen (Maria Arkadieff,
   * 2026-12-09, Fund 2; Migration 20261209001100, showcase_frame) */
  inviteOpen: 'Sichtbar für alle, auch im Web, und für Google und andere Suchmaschinen als „nicht aufnehmen“ markiert',
  /** „Etwas exklusiver“: alles andere, nicht ausgeblendet (S4, S6) */
  invite: 'Sichtbar für Mitglieder der Gruppe {name} und angenommene Follower:innen des Schaufensters',
  /** „Etwas exklusiver“ mit Digitaler Visitenkarte, nicht ausgeblendet: Auch wer den Link zur Karte hat, sieht es, auf
   * jedem Gerät und dauerhaft (Maria Arkadieff, 2026-12-09: „nur bei An die vollständige Liste“) */
  inviteCard: 'Sichtbar für angenommene Follower:innen des Schaufensters, Mitglieder der Gruppe {name} und alle, die den Link zur Digitalen Visitenkarte oder ihren QR-Code öffnen',
  /** „Konspirativ“, nicht ausgeblendet (S4; Daria, 07.12.2026: „Mitglieder der Gruppe und eingeladene Follower des Schaufensters“) */
  hidden: 'Sichtbar für Mitglieder der Gruppe {name} und eingeladene Follower:innen des Schaufensters',
} as const;

/**
 * Schalter je Angabe eines Schaufensters auf „Etwas exklusiver“ und „Konspirativ“. Er heißt nach dem Kreis, der
 * zuschaut, und bedeutet eingeschaltet immer: nur Mitglieder der Gruppe (Daria, 07.12.2026: „Immer immer immer explizit
 * schreiben“). Bei „Demokratisch“ bleibt der Schalter „Für alle sichtbar, auch im Web“.
 */
/**
 * Jeder Schalter nennt, wer die Angabe sieht, und steht an, wenn dieser Kreis sie sieht; aus heißt immer „nicht“
 * (Daria, 07.12.2026: „immer andersrum, also die NICHT Version mit Schalter aus“).
 */

// „auch“ knüpft an die Aufzählung „Sichtbar für …“ davor an (Maria Arkadieff, 2026-12-09, Kommentar „auch“ am Schalter).
// Steht davor keine Aufzählung, etwa unter dem Absatz einer gekoppelten Angabe, heißt der Schalter ohne „auch“
// (SHOW_SWITCH_PLAIN; Maria Arkadieff, 2026-12-09: „wieso ‚auch‘, da stand ja davor nix“, „dort gab es ja davor eine Aufzählung“).
export const SHOW_SWITCH: Record<'invite' | 'hidden', string> = {
  invite: 'Sichtbar auch für angenommene Follower:innen des Schaufensters',
  hidden: 'Sichtbar auch für eingeladene Follower:innen des Schaufensters',
};
export const SHOW_SWITCH_PLAIN: Record<'invite' | 'hidden', string> = {
  invite: 'Sichtbar für angenommene Follower:innen des Schaufensters',
  hidden: 'Sichtbar für eingeladene Follower:innen des Schaufensters',
};

/**
 * Zeile unter Mail oder Telefon im Schaufenster, wenn die Gründer:in dieselbe Angabe auf ihrer eigenen Digitalen
 * Visitenkarte ausgeblendet hat (Fund 5, Migration 20261209001000). Sie steht statt „Sichtbar für …“, mit „ändern“
 * dahinter (Maria Arkadieff, 2026-12-09: „Diese Telefonnummer in der digitalen Visitenkarte und hier im Schaufenster
 * ausgeblendet, außer für angenommene Follower des Schaufensters Auentee. ändern“). Bei „Etwas exklusiver“ und
 * „Konspirativ“ nennt sie die Follower, wenn der Schalter sie freigibt (Migrationen 20261209001100 und 20261209001200).
 * {name} ist der Name des Schaufensters. Ohne Punkt am Ende, „ändern“ und „So lassen“ setzt PrivacyOption dahinter.
 */
export const COUPLED_FIELD: Record<'email' | 'phone', string> = {
  email: 'Diese E-Mail-Adresse ist in der Digitalen Visitenkarte und hier im Schaufenster ausgeblendet',
  phone: 'Diese Telefonnummer ist in der Digitalen Visitenkarte und hier im Schaufenster ausgeblendet',
};
export const COUPLED_FIELD_FOLLOWERS: Record<'invite' | 'hidden', Record<'email' | 'phone', string>> = {
  invite: {
    email: 'Diese E-Mail-Adresse ist in der Digitalen Visitenkarte und hier im Schaufenster ausgeblendet, außer für angenommene Follower:innen des Schaufensters {name}',
    phone: 'Diese Telefonnummer ist in der Digitalen Visitenkarte und hier im Schaufenster ausgeblendet, außer für angenommene Follower:innen des Schaufensters {name}',
  },
  hidden: {
    email: 'Diese E-Mail-Adresse ist in der Digitalen Visitenkarte und hier im Schaufenster ausgeblendet, außer für eingeladene Follower:innen des Schaufensters {name}',
    phone: 'Diese Telefonnummer ist in der Digitalen Visitenkarte und hier im Schaufenster ausgeblendet, außer für eingeladene Follower:innen des Schaufensters {name}',
  },
};

/**
 * Dieselbe Kopplung von der anderen Seite: unter Mail oder Telefon Deiner Digitalen Visitenkarte, wenn das Ausblenden
 * dort auch Schaufenster ausblendet, die Du gegründet hast (Maria Arkadieff, 2026-12-09: „Ist es durchgehend so?“,
 * Regel „Schalter sind dort bedienbar, wo sie wirken“). Genannt sind nur Schaufenster, deren Follower-Schalter dort
 * steht, also „Etwas exklusiver“ und „Konspirativ“ (2026-12-10). {name} ist das Schaufenster; bei mehreren nennt
 * COUPLED_CARD_MANY alle ({names}) und COUPLED_CARD_EXCEPT die Follower, die sie trotzdem sehen ({list}, aus
 * FOLLOWERS_OF). Ohne Punkt.
 */
export const COUPLED_CARD: Record<'email' | 'phone', string> = {
  email: 'Diese E-Mail-Adresse ist hier in der Digitalen Visitenkarte und im Schaufenster {name} ausgeblendet',
  phone: 'Diese Telefonnummer ist hier in der Digitalen Visitenkarte und im Schaufenster {name} ausgeblendet',
};
export const COUPLED_CARD_FOLLOWERS: Record<'invite' | 'hidden', Record<'email' | 'phone', string>> = {
  invite: {
    email: 'Diese E-Mail-Adresse ist hier in der Digitalen Visitenkarte und im Schaufenster {name} ausgeblendet, außer für angenommene Follower:innen des Schaufensters',
    phone: 'Diese Telefonnummer ist hier in der Digitalen Visitenkarte und im Schaufenster {name} ausgeblendet, außer für angenommene Follower:innen des Schaufensters',
  },
  hidden: {
    email: 'Diese E-Mail-Adresse ist hier in der Digitalen Visitenkarte und im Schaufenster {name} ausgeblendet, außer für eingeladene Follower:innen des Schaufensters',
    phone: 'Diese Telefonnummer ist hier in der Digitalen Visitenkarte und im Schaufenster {name} ausgeblendet, außer für eingeladene Follower:innen des Schaufensters',
  },
};
export const COUPLED_CARD_MANY: Record<'email' | 'phone', string> = {
  email: 'Diese E-Mail-Adresse ist hier in der Digitalen Visitenkarte und in den Schaufenstern {names} ausgeblendet',
  phone: 'Diese Telefonnummer ist hier in der Digitalen Visitenkarte und in den Schaufenstern {names} ausgeblendet',
};
export const COUPLED_CARD_EXCEPT = '{text}, außer für {list}';
export const FOLLOWERS_OF: Record<'invite' | 'hidden', string> = {
  invite: 'angenommene Follower:innen des Schaufensters {name}',
  hidden: 'eingeladene Follower:innen des Schaufensters {name}',
};
/** Schalter eines Schaufensters auf Deiner Digitalen Visitenkarte: mit Namen, denn dort ist nicht „hier“ */
export const SHOW_SWITCH_NAMED: Record<'invite' | 'hidden', string> = {
  invite: 'Sichtbar für angenommene Follower:innen des Schaufensters {name}',
  hidden: 'Sichtbar für eingeladene Follower:innen des Schaufensters {name}',
};

/**
 * Hinweis auf der Druckbaren Visitenkarte zum QR-Code (Maria Arkadieff, 2026-12-09: „Wie Dein Teilen-Link“; Fund 3:
 * das übrige Team druckt ohne Ausgeblendetes).
 */
export const PRINT_CARD_LINK = {
  founder:
    'Der QR-Code enthält einen neuen Link zur Digitalen Visitenkarte, wie beim Teilen. Ausgeblendete Angaben zeigt er nur in den ersten 2 Std. ab jetzt und nur auf dem Gerät, das ihn zuerst öffnet.',
  team: 'Ausgeblendete Angaben stehen nicht auf dieser Karte, und ihr QR-Code zeigt sie nicht. Nur die Gründer:in kann die Karte mit ihnen drucken.',
} as const;

/** Angaben, vor deren Veröffentlichung gewarnt wird (Daria, 03.12.2026: private Adresse, E-Mail, Telefonnummer) */
export type PrivateField = 'address' | 'email' | 'phone';

/** Übersetzt und setzt Werte ein; in der App t() aus data/texts, im Test die Vorlage selbst */
export type Translate = (template: string, values?: Record<string, string | number>) => string;
const fill: Translate = (template, values = {}) => template.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));

export const FIELD_LABEL: Record<PrivateField, string> = {
  address: 'Adresse',
  email: 'E-Mail-Adresse',
  phone: 'Telefonnummer',
};
const FIELD_YOUR: Record<PrivateField, string> = {
  address: 'Deine Adresse',
  email: 'Deine E-Mail-Adresse',
  phone: 'Deine Telefonnummer',
};

/** „Adresse“, „Adresse und Telefonnummer“, „Adresse, E-Mail-Adresse und Telefonnummer“ */
export function listWords(words: string[], tr: Translate = fill): string {
  if (words.length < 2) return words[0] ?? '';
  return tr('{first} und {last}', { first: words.slice(0, -1).join(', '), last: words[words.length - 1] });
}

/** Reihenfolge der Angaben in jedem Satz: Adresse, E-Mail, Telefon */
const ORDER: PrivateField[] = ['address', 'email', 'phone'];
const sorted = (fields: PrivateField[]) => ORDER.filter((f) => fields.includes(f));

/** Überschrift der Folgen in Rot (Daria, 07.12.2026) */
export const CONSEQUENCES_TITLE = 'Was dann passieren kann';

/** Wo die Webseite eines Schaufensters steht, mit Kurzname, sonst allgemein */
const webAddress = (slug: string | undefined, tr: Translate) =>
  slug ? tr('auf Deiner Webseite unter kiezcoins.de/s/{slug}', { slug }) : tr('auf Deiner Webseite unter kiezcoins.de/s/');

/**
 * Wer die Angaben dann sieht, immer im Muster „Alle, die …, sehen …“ (Daria, 07.12.2026: „konsistent schreiben, dass x
 * y z gesehen wird“). Nur dort, wo eine unbestimmte Zahl von Menschen Zugang bekäme: Webseite des Schaufensters bei
 * „Demokratisch“ und Digitale Visitenkarte. Links zum Folgen und zur Digitalen Visitenkarte bekommen keine Warnung
 * (Daria, 07.12.2026: „erstmal nicht“).
 */
export function searchWarning(fields: PrivateField[], where: 'web' | 'card' = 'web', tr: Translate = fill, slug?: string): string {
  const list = sorted(fields);
  const subject = list.length ? listWords(list.map((f) => tr(FIELD_YOUR[f])), tr) : tr('Deine Angaben');
  const who =
    where === 'card'
      ? tr('Alle, die Deine Digitale Visitenkarte öffnen, sehen {subject}, auch ohne Anmeldung.', { subject })
      : tr('Alle, die Dein Schaufenster in der App oder {web} öffnen, sehen {subject}, auch ohne Anmeldung.', { subject, web: webAddress(slug, tr) });
  return `${who} ${tr('Gib nur frei, was alle über Dich wissen sollen.')}`;
}

/**
 * Mögliche Folgen, rot unter dem Schalter und in der Rückfrage beim Speichern (Daria, 07.12.2026: „wenn ich den
 * Schalter anmache und Daten im Web freischalte, müssen damit auf Rot mögliche Konsequenzen angezeigt werden“). Erst was
 * jede Angabe für sich bedeutet, dann was für alle gilt. Nur Folgen, die wirklich eintreten können: Digitale
 * Visitenkarten gibt KiezCoins Suchmaschinen nie mit Mail und Telefon (api/s.mjs), Schaufenster erst nach 30 Tagen und
 * nur mit „Bei Google und anderen Suchmaschinen finden lassen“ (Migration 20261207000300). KI-Dienste und Programme,
 * die eine Seite wie ein Mensch abrufen, erkennt der Server nicht, sie bekommen alles sofort.
 */
export function publishConsequences(fields: PrivateField[], where: 'web' | 'card' = 'web', tr: Translate = fill, searchListing?: boolean): string[] {
  const list = sorted(fields);
  const these = list.length ? tr('diese {fields}', { fields: listWords(list.map((f) => tr(FIELD_LABEL[f])), tr) }) : tr('diese Angaben');
  const own: Record<PrivateField, string> = {
    address: 'Fremde wissen, wo Du wohnst oder arbeitest, und können vor der Tür stehen.',
    email: 'Programme sammeln Mail-Adressen von öffentlichen Seiten: mehr Spam und gefälschte Mails, die Dich mit Namen ansprechen.',
    phone: 'Programme sammeln Telefonnummern: Werbeanrufe, Betrugsanrufe und Nachrichten von Unbekannten.',
  };
  return [
    ...list.map((f) => tr(own[f])),
    // Die Angabe beim Namen nennen (Daria, 07.12.2026: „speichern diese {Adresse || Telefonnummer}“)
    tr('KI-Dienste wie Gemini oder ChatGPT und andere Programme, die Seiten lesen, können {these} sofort speichern.', { these }),
    // Suchmaschinen immer als letzte Zeile: Dort hängt PrivacyOption den Link zum Ausschalten an. Wird die Einstellung
    // genannt, steht auch, wie sie gerade steht (Daria, 07.12.2026); unbekannt bleibt der Satz allgemein.
    where === 'card'
      ? tr('KiezCoins markiert Digitale Visitenkarten für Google und andere Suchmaschinen als „nicht aufnehmen“. Es ist daher nicht wahrscheinlich, dass sie in deren Ergebnissen erscheinen.')
      : searchListing === true
        ? tr('„Bei Google und anderen Suchmaschinen finden lassen“ ist an: Google und andere Suchmaschinen lesen {these} nach 30 Tagen mit dieser Einstellung aus. Aus ihren Ergebnissen verschwindet sie oft erst Wochen nach dem Ausblenden.', { these })
        : searchListing === false
          ? tr('„Bei Google und anderen Suchmaschinen finden lassen“ ist aus: Google und andere Suchmaschinen bekommen {these} nicht.', { these })
          : tr('Ist „Bei Google und anderen Suchmaschinen finden lassen“ an, lesen Google und andere Suchmaschinen sie nach 30 Tagen mit dieser Einstellung aus. Aus ihren Ergebnissen verschwindet sie oft erst Wochen nach dem Ausblenden.'),
    // „Wer sie einmal kopiert hat, behält sie“ entfällt: zu selbstverständlich (Daria, 07.12.2026)
  ];
}

/** Titel der Rückfrage vor dem Speichern */
export const WARNING_TITLE = 'Öffentlich machen?';

/** Knöpfe der Rückfrage: freigeben, ausblenden, abbrechen */
export const WARNING_BUTTONS = {
  publish: 'Trotzdem öffentlich',
  hide: 'Ausblenden',
  cancel: 'Abbrechen',
} as const;

/**
 * Welche der Angaben werden mit diesem Speichern neu öffentlich? Neu heißt: Sie steht jetzt öffentlich da und stand
 * vorher nicht so da (war leer, ausgeblendet oder anders). Unverändert Öffentliches fragt nicht noch einmal.
 */
export function newlyPublic(
  before: Partial<Record<PrivateField, { value?: string | null; hidden?: boolean }>>,
  after: Partial<Record<PrivateField, { value?: string | null; hidden?: boolean }>>,
): PrivateField[] {
  const shown = (x?: { value?: string | null; hidden?: boolean }) => (x && !x.hidden ? String(x.value ?? '').trim() : '');
  return ORDER.filter((f) => {
    const now = shown(after[f]);
    return !!now && now !== shown(before[f]);
  });
}

/** In welcher Rolle jemand ausgeblendete Angaben sieht (Daria, 03.12.2026: „Du bist: Eigentümerin“) */
export type ViewerRole = 'owner' | 'founder' | 'team' | 'member' | 'follower' | 'shareLink';

/** Was hinter „Du bist:“ steht, `{name}` ist Schaufenster oder Gruppe */
export const ROLE_WORD: Record<Exclude<ViewerRole, 'shareLink'>, string> = {
  owner: 'Eigentümer:in dieser Digitalen Visitenkarte',
  founder: 'Gründer:in von {name}',
  team: 'im Team von {name}',
  member: 'in der Gruppe {name}',
  follower: 'angenommene Follower:in von {name}',
};

/**
 * Satz bei einer Karte oder Seite, die ausgeblendete Angaben zeigt (Daria, 03.12.2026: „Du siehst die Telefonnummer
 * und die Email in diesem Fenster, weil Du berechtigt bist. Du bist: Eigentümerin“). `what` aus `hiddenWhat`, schon übersetzt. Ohne
 * ausgeblendete Angabe kein Satz.
 */
export function seenBecause(what: string[], role: ViewerRole, name = '', tr: Translate = fill): string | null {
  if (!what.length) return null;
  const fields = listWords(what, tr);
  if (role === 'shareLink') {
    return tr('Du siehst {fields}, weil Du diese Digitale Visitenkarte über ihren Link geöffnet hast.', { fields });
  }
  return tr('Du siehst {fields}, weil Du berechtigt bist. Du bist: {role}. Für alle anderen ist das ausgeblendet.', {
    fields,
    role: tr(ROLE_WORD[role], { name }),
  });
}

/** Namen der ausgeblendeten Angaben, die gerade dastehen: „Adresse“, „E-Mail-Adresse“, „2 Links“ */
export function hiddenWhat(present: Partial<Record<PrivateField, boolean>>, hidden: PrivateField[], hiddenLinks: number, tr: Translate = fill): string[] {
  const out = sorted(hidden.filter((f) => present[f])).map((f) => tr(FIELD_LABEL[f]));
  if (hiddenLinks === 1) out.push(tr('1 Link'));
  else if (hiddenLinks > 1) out.push(tr('{n} Links', { n: hiddenLinks }));
  return out;
}

/**
 * FAQ „Wer sieht was?“ (Daria, 03.12.2026: „Wir brauchen ein FAQ“), Route `account/privatheit`. Die Antworten nehmen
 * die Sätze oben auf, damit Auswahl, Hinweise und FAQ dasselbe sagen.
 */
/**
 * „Gesicht zeigen“ (Maria Arkadieff, 2026-12-22): was mit dem Gesicht passiert. Steht in der FAQ „Wer sieht was?“ und
 * in der Erklärung unter der Eingabe an den Kater. Grundlage: public/gesicht/gesicht.js schickt nur gemittelte Zahlen
 * an die App, die App schickt nur den erkannten Ausdruck an den Kater (faceMessage) und speichert nichts.
 */
export const FACE_LOOK_TEXT =
  'Die Kamera läuft etwa zwei Sekunden. Was Dein Gesicht gerade macht, zum Beispiel ein Lächeln, erkennt Dein Gerät selbst. Bilder verlassen Dein Gerät nicht. Nur dieser Ausdruck geht in ein paar Wörtern an den Kater, eine KI. Das Cat The Käptn Modell errät daraus, wie es Dir möglicherweise geht, und fragt, ob es richtig liegt. Wir speichern nichts davon auf unseren Servern. Das Gespräch bleibt auf Deinem Gerät und verschwindet 12 Stunden nach Deiner letzten Nachricht.';

/** Dasselbe für das Hallo im Onboarding: Dort rät die App selbst, ohne KI */
export const FACE_LOOK_LOCAL_TEXT =
  'Die Kamera läuft etwa zwei Sekunden. Was Dein Gesicht gerade macht, zum Beispiel ein Lächeln, erkennt Dein Gerät selbst. Hier bleibt alles auf Deinem Gerät, nichts wird gespeichert. Später im Gespräch mit dem Kater geht nur dieser Ausdruck an die KI.';

export const PRIVACY_FAQ: { heading: string; items: { question: string; answer: string }[] }[] = [
  {
    heading: 'Die Stufen der Sichtbarkeit',
    items: [
      {
        question: 'Was bedeutet „Demokratisch“ für die Sichtbarkeit eines Schaufensters?',
        answer: `${SHOWCASE_LEVEL_TEXT.public} Suchmaschinen dürfen die Seite aufnehmen. Die Stufe „Demokratisch“ gibt es nur für Schaufenster, nicht für Gruppen.`,
      },
      {
        question: 'Was bedeutet „Etwas exklusiver“ für die Sichtbarkeit eines Schaufensters und einer Gruppe?',
        answer: `Schaufenster: ${SHOWCASE_LEVEL_TEXT.invite} Gruppe: ${GROUP_LEVEL_TEXT.invite}`,
      },
      {
        question: 'Was bedeutet „Konspirativ“ für die Sichtbarkeit eines Schaufensters und einer Gruppe?',
        answer: `Schaufenster: ${SHOWCASE_LEVEL_TEXT.hidden} Gruppe: ${GROUP_LEVEL_TEXT.hidden} Jede neue Gruppe startet konspirativ.`,
      },
      {
        question: 'Warum hat eine Digitale Visitenkarte keine Stufe?',
        answer: `Eine Digitale Visitenkarte gibst Du selbst weiter, deshalb gilt für sie immer „${LEVEL_WORD.card}“. ${CARD_LEVEL_TEXT}`,
      },
    ],
  },
  {
    heading: 'Wer sieht was',
    items: [
      {
        question: 'Wer sieht Angaben, die ich ausblende?',
        answer:
          'Im Schaufenster sehen auf jeder Stufe nur Mitglieder der Gruppe die ausgeblendeten Angaben. Follower:innen des Schaufensters sehen sie nicht. Auf einer Digitalen Visitenkarte sieht sie, wer den Link zur Digitalen Visitenkarte in den ersten 2 Stunden nach dem Teilen öffnet, und nur auf dem Gerät, das ihn zuerst öffnet. Ist die Digitale Visitenkarte mit einer Gruppe verbunden, sehen sie auch die Gründer:in und alle anderen Mitglieder Deiner Gruppe. Hast Du als Gründer:in E-Mail-Adresse oder Telefonnummer auf Deiner eigenen Digitalen Visitenkarte ausgeblendet, bleibt dieselbe Angabe auch im Schaufenster ausgeblendet. Bei „Etwas exklusiver“ sehen sie angenommene Follower:innen des Schaufensters, bei „Konspirativ“ eingeladene Follower:innen, jeweils wenn ihr Schalter an ist.',
      },
      {
        question: 'Warum sehe ich Angaben, die ausgeblendet sind?',
        answer:
          'Weil Du berechtigt bist. Der Hinweis darunter nennt Deine Rolle: Eigentümer:in der Digitalen Visitenkarte, Gründer:in, im Team oder Mitglied der Gruppe. Alle anderen sehen diese Angaben nicht.',
      },
      {
        question: 'Wer ist das Team?',
        answer: 'Das Team sind die Mitglieder der Gruppe, die die Gründer:in zum Posten ausgewählt hat. Das Team ist nicht die ganze Gruppe.',
      },
      {
        question: 'Was bedeutet „Privat“ für die Sichtbarkeit eines Posts?',
        answer: 'Privat heißt immer: nur Dein eigener Feed. Nur Du siehst einen privaten Post.',
      },
      {
        // Eigene Sticker (Maria Arkadieff, 2026-12-10; Migration 20261210000200, can_read_sticker)
        question: 'Wer sieht meine eigenen Sticker?',
        answer: 'Deine Kollektionen siehst nur Du. Klebst Du einen Sticker auf das Foto eines Posts, sehen ihn alle, die den Post sehen, und sonst niemand. Die Datei liegt im privaten Speicher, ein Link zu ihr funktioniert nur für sie.',
      },
      {
        // Videos in Posts (Maria Arkadieff, 2026-12-22; Migration 20261222000600, Edge Function `videos`); Reels beim
        // Weiterposten (2026-12-23)
        question: 'Wer sieht meine Videos, und wie lange?',
        answer: 'Ein Video sehen alle, die den Post sehen, und sonst niemand. Den Link zum Abspielen gibt es nur, wenn man den Post lesen darf, und er gilt 6 Stunden. Das Video liegt 7 Tage bei Cloudflare in der EU und wird dann gelöscht. Danach zeigt der Slide sein Standbild, das bleibt wie ein Foto. Postest Du den Post weiter, gehen die Videos mit: auf Instagram und Facebook das erste als Reel, auf BlueSky und Mastodon das erste statt der Fotos, auf Telegram alle im Album. Dort bleiben sie, bis Du sie löschst.',
      },
      {
        // Rätsel (Daria, 2026-12-10 und 2026-12-12; Migrationen 20261210000100 und 20261210000300)
        question: 'Wer sieht bei einem Rätsel was?',
        answer: 'Die Frage sehen alle, die den Post sehen, auch ein Bild und Sticker daran. Jeder Versuch ist ein öffentlicher Kommentar. Eine richtige Lösung steht dort nur als „Gelöst!“, damit niemandem das Rätsel verraten wird. Deine Belohnung, also Bild und Text, kommt als Kommentar der Krabbe unter „Gelöst!“. Diesen Kommentar sehen nur die Person, die gelöst hat, und Du. Bis dahin liegt die Belohnung auf dem Server und kommt gar nicht erst in die App.',
      },
      {
        // „Gesicht zeigen“ (Maria Arkadieff, 2026-12-22)
        question: 'Wer sieht mein Gesicht, wenn ich es dem Kater zeige?',
        answer: `Niemand außer Dir. ${FACE_LOOK_TEXT}`,
      },
    ],
  },
  {
    heading: 'Suchmaschinen',
    items: [
      {
        question: 'Finden Suchmaschinen meine Adresse, E-Mail-Adresse oder Telefonnummer?',
        answer:
          'Digitale Visitenkarten nennt KiezCoins keiner Suchmaschine und markiert sie für Google und andere Suchmaschinen als „nicht aufnehmen“. Es ist daher nicht wahrscheinlich, dass sie in deren Ergebnissen erscheinen. Sie steht nur hinter dem Link zur Digitalen Visitenkarte. KI-Dienste wie Gemini oder ChatGPT und andere Programme, die Seiten wie ein Mensch lesen, sehen dagegen sofort alles, was öffentlich steht. Auf einem Schaufenster finden Suchmaschinen diese Angaben nur, wenn es auf „Demokratisch“ steht und „Bei Google und anderen Suchmaschinen finden lassen“ eingeschaltet ist, und erst, wenn das Schaufenster 30 Tage ohne Unterbrechung öffentlich war. Wird eine Angabe neu öffentlich, beginnen die 30 Tage von vorn. Bevor eine dieser Angaben öffentlich wird, fragt KiezCoins nach.',
      },
      {
        question: 'Wie bekomme ich eine Angabe wieder aus dem Netz?',
        answer:
          'Blende sie aus oder lösche sie. KiezCoins nimmt sie sofort von der Seite. Suchmaschinen merken das erst bei ihrem nächsten Besuch, das dauert Tage bis Wochen. Bis dahin zeigen sie die alte Angabe.',
      },
    ],
  },
];

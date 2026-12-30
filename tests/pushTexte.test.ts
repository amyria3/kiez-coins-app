import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, it } from 'node:test';

import { KNOWN_WORDS, PUSH_LANGS, TEMPLATES, translatePush } from '../supabase/functions/push/texte';

// Mitteilungen in der Sprache des Geräts (2026-12-23, supabase/functions/push/texte.ts)

describe('Mitteilungen übersetzen', () => {
  it('Deutsch und unbekannte Sprachen bleiben', () => {
    const row = { title: 'Neue Freundschaftsanfrage', body: 'Kim möchte mit Dir befreundet sein.' };
    assert.deepEqual(translatePush('de', 'friends', row.title, row.body), row);
    assert.deepEqual(translatePush(null, 'friends', row.title, row.body), row);
    assert.deepEqual(translatePush('xx', 'friends', row.title, row.body), row);
  });
  it('Termin aus einem Kalender nennt den Kalender, mit Ort (2026-12-28)', () => {
    assert.deepEqual(translatePush('en', 'reminders', 'Um 11:30: Klavier', 'Aus Josefs Family, in einer Stunde.').body, 'From Josefs Family, in an hour.');
    assert.equal(
      translatePush('en', 'reminders', 'Um 15:00: Treffen', 'Aus Termine, in einer Stunde. Ort: Café Fleury, Berlin.').body,
      'From Termine, in an hour. Place: Café Fleury, Berlin.',
    );
    assert.equal(translatePush('en', 'reminders', 'Um 15:00: Lesung', 'Auentee, in einer Stunde.').body, 'Auentee, in an hour.');
  });
  it('Titel und Text mit Namen und Post', () => {
    assert.deepEqual(translatePush('en', 'comments', 'Neuer Kommentar zu „Hof fegen“', 'Kim: Bild'), {
      title: 'New comment on “Hof fegen”',
      body: 'Kim: Picture',
    });
    assert.equal(translatePush('fr', 'challenges', 'x', 'Kim hat „Dein Post“ angenommen.').body, 'Kim a accepté « Ta publication ».');
    assert.equal(translatePush('ru', 'friends', 'x', 'Jemand möchte mit Dir befreundet sein.').body, 'Кто-то хочет добавить тебя в друзья.');
  });
  it('Post-Titel mit Anführungszeichen und Wörtern aus den Vorlagen', () => {
    const body = 'Kim hat „Wer hat Dich erwähnt?“ nicht als erledigt bestätigt: „Foto fehlt“';
    assert.equal(
      translatePush('en', 'challenges', 'Nicht bestätigt', body).body,
      'Kim didn’t confirm “Wer hat Dich erwähnt?” as done: “Foto fehlt”',
    );
  });
  it('nur in der eigenen Art: Nachrichten und Kommentare bleiben, wie sie sind', () => {
    // Kommentar, der zufällig wie eine Vorlage klingt
    assert.equal(translatePush('en', 'comments', 'x', 'In einer Stunde.').body, 'In einer Stunde.');
    assert.equal(translatePush('en', 'messages', 'Kim', 'Bis gleich!').body, 'Bis gleich!');
    assert.equal(translatePush('en', 'messages', 'Kim', 'hat Dir geschrieben.').body, 'sent you a message.');
  });
  it('Mehrzahl', () => {
    assert.equal(translatePush('ru', 'likes', 'x', 'Kim und 3 anderen gefällt „A“.').body, 'Kim и ещё 3 человека оценили «A».');
    assert.equal(translatePush('ru', 'likes', 'x', 'Kim und 5 anderen gefällt „A“.').body, 'Kim и ещё 5 человек оценили «A».');
    assert.equal(translatePush('uk', 'reminders', 'x', 'In 21 Minuten.').body, 'Через 21 хвилину.');
    assert.equal(translatePush('ru', 'reminders', 'x', 'Noch 2 Minuten Zeit.').body, 'Осталось 2 минуты.');
  });
  it('Datum je Sprache, Uhrzeit bleibt', () => {
    assert.equal(
      translatePush('en', 'showcase', 'Termin abgesagt', '„Flohmarkt“ am 24.12. um 9:30 fällt aus.').body,
      '“Flohmarkt” on December 24 at 9:30 is cancelled.',
    );
    assert.match(translatePush('ar', 'showcase', 'x', 'Flohmarkt, 05.01. um 18:00').body, /^Flohmarkt، 5 \S+ الساعة 18:00$/);
  });
  it('Erinnerungen mit Ort und Tagesplan', () => {
    assert.deepEqual(translatePush('en', 'reminders', 'Morgen um 9:00: Zahnarzt', 'In einer Stunde. Ort: Praxis Mitte.'), {
      title: 'Tomorrow at 9:00: Zahnarzt',
      body: 'In an hour. Place: Praxis Mitte.',
    });
    assert.equal(
      translatePush('fr', 'reminders', 'Heute in Deiner Routine', 'Yoga um 7:00, Steuer bis 12:00, Laufen (noch 2× diese Woche), Geburtstag').body,
      'Yoga à 7:00, Steuer avant 12:00, Laufen (encore 2× cette semaine), Geburtstag',
    );
  });
  it('Kalender nach Blatt G: Anreise, gemeinsame Kalender, Morgenübersicht (2026-12-30)', () => {
    assert.deepEqual(
      translatePush('en', 'reminders', 'Chorprobe um 16:00', 'Dein nächster Termin. Mit dem Fahrrad brauchst Du 12 Minuten. Ort: Philippuskirche.'),
      { title: 'Chorprobe at 16:00', body: 'Your next appointment. By bike it takes you 12 minutes. Place: Philippuskirche.' },
    );
    assert.equal(
      translatePush('ru', 'reminders', 'Zahnarzt um 12:30', 'In einer Stunde. Mit den Öffentlichen brauchst Du ca. 21 Minuten.').body,
      'Через час. На общественном транспорте тебе нужно примерно 21 минуту.',
    );
    assert.deepEqual(translatePush('fr', 'reminders', 'Aus Familie: Jonas abholen', 'In 30 Minuten. Ort: Sporthalle.'), {
      title: 'De Familie : Jonas abholen',
      body: 'Dans 30 minutes. Lieu : Sporthalle.',
    });
    assert.equal(translatePush('en', 'reminders', 'Morgen: Yoga um 7:00', 'Morgen ist es so weit.').title, 'Tomorrow: Yoga at 7:00');
    assert.deepEqual(
      translatePush('en', 'reminders', 'Du hast heute 5 Termine', 'Dein erster Termin ist schon um 9:30 (oh je!). Und Du hast vor: Yoga (noch 2× diese Woche), Steuer bis 18:00.'),
      { title: 'You have 5 appointments today', body: 'Your first appointment is already at 9:30 (oh dear!). And you plan to: Yoga (2× more this week), Steuer by 18:00.' },
    );
    assert.equal(translatePush('uk', 'reminders', 'Du hast heute 2 Termine', 'x').title, 'Сьогодні в тебе 2 зустрічі');
    assert.equal(translatePush('en', 'reminders', 'Du hast heute keine Termine', 'Du hast vor: Klavier üben.').body, 'You plan to: Klavier üben.');
    assert.equal(translatePush('en', 'reminders', 'Du hast heute einen Termin', 'Dein einziger Termin heute ist um 14:00.').body, 'Your only appointment today is at 14:00.');
  });
  it('Kater-Schubser', () => {
    assert.equal(
      translatePush('en', 'reminders', 'Cat The Cäptn', 'Laufen: 1 von 3 diese Woche. Heute wäre gut.').body,
      'Laufen: 1 of 3 this week. Today would be good.',
    );
  });
  it('Meldegrund', () => {
    assert.equal(translatePush('he', 'moderation', 'Neue Meldung', 'Ein Post wurde gemeldet: Spam.').body, 'דווח על פוסט: ספאם.');
  });
  it('jede Sprache hat jede Vorlage', () => {
    for (const lang of PUSH_LANGS.filter((l) => l !== 'de')) {
      assert.notEqual(translatePush(lang, 'friends', 'Neue Freundschaftsanfrage', '').title, 'Neue Freundschaftsanfrage');
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Drift: Ändert eine Migration einen deutschen Baustein, muss die Tafel mitziehen
// ---------------------------------------------------------------------------------------------------------------

/** Letzte Fassung jeder Funktion aus den Migrationen */
function latestFunctions(): Map<string, string> {
  const dir = 'supabase/migrations';
  const out = new Map<string, string>();
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
    const sql = readFileSync(`${dir}/${f}`, 'utf8');
    for (const m of sql.matchAll(/create\s+or\s+replace\s+function\s+(?:public\.)?"?(\w+)"?\s*\([\s\S]*?\$(\w*)\$([\s\S]*?)\$\2\$/gi)) {
      out.set(m[1], m[3]);
    }
  }
  return out;
}

/** Zeichenketten ohne Kommentare, Fehlermeldungen (`raise`, `group_error`), Zeitspannen und Einstellungen */
const literals = (sql: string) =>
  [
    ...sql
      .replace(/--[^\n]*/g, '')
      .replace(/raise\s[^;]*;/gi, '')
      .replace(/group_error\([^;]*;/gi, '')
      .replace(/interval\s+'[^']*'/gi, '')
      .replace(/current_setting\([^)]*\)/gi, '')
      .matchAll(/'((?:[^']|'')*)'/g)  ].map((m) => m[1].replace(/''/g, "'"));

// Keine Texte für Menschen: Arten, Zustände, Formate, Pfade
const IGNORE = new Set([
  'messages', 'challenges', 'friends', 'showcase', 'mentions', 'comments', 'reminders', 'likes', 'groups', 'moderation',
  'crosspost', 'news', 'draft', 'deleted', 'public', 'accepted', 'reported', 'confirmed', 'paid', 'error', 'start',
  'deadline', 'sachlich', 'frech', 'woche', 'abend', 'challenge_reports', 'crosspost_posts', 'UPDATE', 'INSERT',
  'FMHH24:MI', 'YYYY-MM-DD', 'image/%', 'Cat The Cäptn', 'Europe/Berlin', 'neuigkeit=',
  // Ort hinter Erinnerungen übersetzt translateBody getrennt
  'Ort:',
]);

describe('Vorlagen decken alle Bausteine der Migrationen', () => {
  const fns = latestFunctions();
  const templates = [...TEMPLATES.titles, ...TEMPLATES.bodies].map((t) => t.de);
  const covered = (lit: string) => {
    const s = lit.trim().replace(/^[,:.]\s*|\s*[,:.]$/g, '');
    if (s.length < 2 || !/\p{L}/u.test(s) || IGNORE.has(lit.trim())) return true;
    if (/^[/?&]/.test(s) || /^\w+$/.test(s) && s === s.toLowerCase()) return true;
    if (KNOWN_WORDS.includes(s)) return true;
    // Bausteine mit Anführungszeichen stehen in der Vorlage um den Platzhalter herum
    const plain = s.replace(/[„“]/g, '');
    return templates.some((t) => t.includes(s) || t.replace(/\{\w+\}/g, '').replace(/[„“]/g, '').includes(plain));
  };

  it('alle Funktionen, die Mitteilungen bauen', () => {
    const names = [...fns.entries()]
      .filter(([n, body]) => n !== 'queue_push' && n !== 'send_push_later' && /queue_push\s*\(/.test(body))
      .map(([n]) => n);
    // Bausteine, die in Hilfsfunktionen entstehen
    names.push('reminder_pushes_due', 'reminder_day_plan', 'push_title', 'push_name', 'push_report_reason');
    // Kalender nach Blatt G (Migration 20261230003000_kalender_mitteilungen)
    names.push('group_entry_pushes_due', 'reminder_day_overview', 'push_travel_text', 'push_lead_text', 'push_start_text');
    // Ort ohne doppelten Punkt (Migration 20261230004000_ort_ohne_doppelpunkt)
    names.push('push_place_text');
    assert.ok(names.length > 20, `nur ${names.length} Funktionen gefunden`);
    const missing: string[] = [];
    for (const n of names) for (const lit of literals(fns.get(n) ?? '')) if (!covered(lit)) missing.push(`${n}: '${lit}'`);
    assert.deepEqual(missing, [], 'Bausteine ohne Vorlage in supabase/functions/push/texte.ts');
  });

  it('alle Kater-Schubser', () => {
    const sql = readdirSync('supabase/migrations')
      .filter((f) => f.endsWith('.sql'))
      .map((f) => readFileSync(`supabase/migrations/${f}`, 'utf8'))
      .join('\n');
    const texts: string[] = [];
    for (const block of sql.matchAll(/insert into public\.kater_schubser_texte[\s\S]*?;/g))
      for (const m of block[0].matchAll(/\('(?:woche|abend)',\s*'\w+',\s*'((?:[^']|'')*)'\)/g)) texts.push(m[1].replace(/''/g, "'"));
    assert.ok(texts.length >= 11);
    for (const text of texts) {
      const sample = text.replace('{ding}', 'Laufen').replace('{stand}', '1 von 3').replace('{liste}', 'Yoga, Steuer');
      assert.ok(TEMPLATES.matches('body', 'reminders', sample), `Kater-Text ohne Vorlage: ${text}`);
    }
  });
});

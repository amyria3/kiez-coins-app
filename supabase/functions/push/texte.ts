// Mitteilungen in der Sprache des Geräts (Maria Arkadieff, 2026-12-23: „Jede Mitteilung kommt in der Sprache der
// Person“). Plan: Documentation, kiez-coins/offen/2026-12-23_offen_push-sprache.md.
//
// Die Datenbank baut Titel und Text weiter auf Deutsch (`queue_push` in rund 25 SQL-Funktionen). Die Edge Function
// `push` übersetzt beim Versand je Gerät (`push_subscriptions.lang`, Migration 20261223000800_push_sprache):
//
// * Jede Vorlage ist ein ganzer Titel oder ganzer Text mit Platzhaltern, verankert am Anfang und am Ende. Keine
//   Teilersetzung mitten im Text, sonst träfe sie auch Post-Titel, Namen und Nachrichten.
// * Vorlagen gelten nur für ihre Art (`category`). Was keiner Vorlage entspricht, geht unverändert deutsch hinaus,
//   z. B. Nachrichten, Kommentare, Erwähnungen und die Neuigkeiten, deren Text Maria selbst schreibt.
// * Ändert eine Migration einen deutschen Baustein, schlägt `tests/pushTexte.test.ts` fehl: Er zieht alle Bausteine
//   aus den Migrationen und prüft, dass jeder hier eine Vorlage hat.
//
// Ansprache mit „Du“ wie in der App. Wer handelt, ist unbekannt (die Warteschlange kennt nur den Namen), darum wie in
// der App: Russisch und Ukrainisch „(а)“, Hebräisch „/ה“, Arabisch die Grundform. Wo die Person selbst gemeint ist,
// stehen Formen ohne Geschlecht. Übersetzt von Hand, DeepL kennt diese Texte nicht.
//
// Reines TypeScript ohne Importe, damit die Tests (Node) und die Edge Function (Deno) dieselbe Datei nutzen.

export const PUSH_LANGS = ['de', 'en', 'fr', 'uk', 'ru', 'ar', 'he'] as const;
export type PushLang = (typeof PUSH_LANGS)[number];
type L = Exclude<PushLang, 'de'>;
const OTHER: readonly L[] = ['en', 'fr', 'uk', 'ru', 'ar', 'he'];

export const isPushLang = (v: unknown): v is PushLang => typeof v === 'string' && (PUSH_LANGS as readonly string[]).includes(v);

type Vals = Record<string, string>;
type Out = string | ((v: Vals) => string);
type Tr = Record<L, Out>;

/**
 * Platzhalter und was sie in der deutschen Fassung treffen. `post` ist `push_title` samt deutschen Anführungszeichen,
 * `datum` und `zeit` kommen aus `to_char` (`DD.MM.`, `FMHH24:MI`), `stand` aus „2 von 3“.
 */
const SLOTS: Record<string, string> = {
  name: '(.+?)',
  gruppe: '(.+?)',
  ding: '(.+?)',
  plattform: '(.+?)',
  grund: '(.+?)',
  text: '(.+)',
  ort: '(.+)',
  liste: '(.+)',
  post: '„(.+)“',
  n: '(\\d+)',
  zeit: '(\\d{1,2}:\\d{2})',
  datum: '(\\d{2}\\.\\d{2}\\.)',
  stand: '(\\d+ von \\d+)',
};

type Rule = { de: string; cats: string[]; t: Tr; re: RegExp; keys: string[] };
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function compile(de: string): { re: RegExp; keys: string[] } {
  const keys: string[] = [];
  let src = '';
  let last = 0;
  for (const m of de.matchAll(/\{(\w+)\}/g)) {
    src += escape(de.slice(last, m.index)) + (SLOTS[m[1]] ?? '(.+?)');
    keys.push(m[1]);
    last = (m.index ?? 0) + m[0].length;
  }
  src += escape(de.slice(last));
  return { re: new RegExp(`^${src}$`, 's'), keys };
}

const rule = (cats: string | string[], de: string, t: Tr): Rule => ({
  de,
  cats: Array.isArray(cats) ? cats : [cats],
  t,
  ...compile(de),
});

/** Mehrzahl nach den Regeln der Sprache (`Intl.PluralRules`: one, few, many, other) */
const plural = (lang: string, n: string, forms: Partial<Record<string, string>>) =>
  (forms[new Intl.PluralRules(lang).select(Number(n))] ?? forms.other ?? '').replace('{n}', n);

// ---------------------------------------------------------------------------------------------------------------
// Titel
// ---------------------------------------------------------------------------------------------------------------
const CH = 'challenges';
const FR = 'friends';
const SC = 'showcase';
const RM = 'reminders';

export const TITLES: Rule[] = [
  rule(CH, 'Als bezahlt markiert', { en: 'Marked as paid', fr: 'Marqué comme payé', uk: 'Позначено як сплачене', ru: 'Отмечено как оплаченное', ar: 'تم وضع علامة «مدفوع»', he: 'סומן כשולם' }),
  rule(CH, 'Anfrage abgelehnt', { en: 'Request declined', fr: 'Demande refusée', uk: 'Запит відхилено', ru: 'Запрос отклонён', ar: 'تم رفض الطلب', he: 'הבקשה נדחתה' }),
  rule([FR, SC], 'Anfrage angenommen', { en: 'Request accepted', fr: 'Demande acceptée', uk: 'Запит прийнято', ru: 'Запрос принят', ar: 'تم قبول الطلب', he: 'הבקשה התקבלה' }),
  rule(FR, 'Anfrage zum Beitritt', { en: 'Request to join', fr: 'Demande pour rejoindre', uk: 'Запит на вступ', ru: 'Запрос на вступление', ar: 'طلب انضمام', he: 'בקשת הצטרפות' }),
  rule('comments', 'Antwort auf Deinen Kommentar', { en: 'Reply to your comment', fr: 'Réponse à ton commentaire', uk: 'Відповідь на твій коментар', ru: 'Ответ на твой комментарий', ar: 'رد على تعليقك', he: 'תשובה לתגובה שלך' }),
  rule(CH, 'Challenge angenommen', { en: 'Challenge accepted', fr: 'Défi accepté', uk: 'Челендж прийнято', ru: 'Челлендж принят', ar: 'تم قبول التحدي', he: 'האתגר התקבל' }),
  rule(CH, 'Bestätigt', { en: 'Confirmed', fr: 'Confirmé', uk: 'Підтверджено', ru: 'Подтверждено', ar: 'تم التأكيد', he: 'אושר' }),
  rule(CH, 'Coins angekommen', { en: 'Coins received', fr: 'Prime reçue', uk: 'Винагороду отримано', ru: 'Вознаграждение получено', ar: 'وصلت المكافأة', he: 'הפרס התקבל' }),
  rule(CH, 'Du bist dabei', { en: 'You’re in', fr: 'Tu participes', uk: 'Ти береш участь', ru: 'Ты участвуешь', ar: 'لقد انضممت', he: 'נרשמת' }),
  rule(FR, 'Einladung angenommen', { en: 'Invitation accepted', fr: 'Invitation acceptée', uk: 'Запрошення прийнято', ru: 'Приглашение принято', ar: 'تم قبول الدعوة', he: 'ההזמנה התקבלה' }),
  rule(FR, 'Einladung in die Gruppe', { en: 'Group invitation', fr: 'Invitation dans un groupe', uk: 'Запрошення до групи', ru: 'Приглашение в группу', ar: 'دعوة إلى مجموعة', he: 'הזמנה לקבוצה' }),
  rule(CH, 'Erledigt gemeldet', { en: 'Reported as done', fr: 'Signalé comme fait', uk: 'Повідомлено про виконання', ru: 'Сообщено о выполнении', ar: 'تم الإبلاغ عن الإنجاز', he: 'דווח כבוצע' }),
  rule(FR, 'Freundschaft angenommen', { en: 'Friend request accepted', fr: 'Demande d’ami acceptée', uk: 'Запит у друзі прийнято', ru: 'Заявка в друзья принята', ar: 'تم قبول طلب الصداقة', he: 'בקשת החברות התקבלה' }),
  rule('likes', 'Gefällt mir', { en: 'Like', fr: 'J’aime', uk: 'Подобається', ru: 'Нравится', ar: 'إعجاب', he: 'אהבתי' }),
  rule(RM, 'Heute in Deiner Routine', { en: 'Today in your routine', fr: 'Aujourd’hui dans ta routine', uk: 'Сьогодні у твоїй рутині', ru: 'Сегодня в твоей рутине', ar: 'اليوم في روتينك', he: 'היום בשגרה שלך' }),
  rule('likes', 'Lob', { en: 'Praise', fr: 'Éloges', uk: 'Похвала', ru: 'Похвала', ar: 'ثناء', he: 'שבחים' }),
  rule(CH, 'Neu dabei', { en: 'New participant', fr: 'Nouvelle participation', uk: 'Новий учасник', ru: 'Новый участник', ar: 'مشارك جديد', he: 'משתתף/ת חדש/ה' }),
  rule([CH, SC], 'Neue Anfrage', { en: 'New request', fr: 'Nouvelle demande', uk: 'Новий запит', ru: 'Новый запрос', ar: 'طلب جديد', he: 'בקשה חדשה' }),
  rule(SC, 'Neue Follower:in', { en: 'New follower', fr: 'Nouvel abonnement', uk: 'Нова підписка', ru: 'Новая подписка', ar: 'متابع جديد', he: 'עוקב/ת חדש/ה' }),
  rule(FR, 'Neue Freundschaftsanfrage', { en: 'New friend request', fr: 'Nouvelle demande d’ami', uk: 'Новий запит у друзі', ru: 'Новая заявка в друзья', ar: 'طلب صداقة جديد', he: 'בקשת חברות חדשה' }),
  rule('moderation', 'Neue Meldung', { en: 'New report', fr: 'Nouveau signalement', uk: 'Нова скарга', ru: 'Новая жалоба', ar: 'بلاغ جديد', he: 'דיווח חדש' }),
  rule(CH, 'Nicht bestätigt', { en: 'Not confirmed', fr: 'Non confirmé', uk: 'Не підтверджено', ru: 'Не подтверждено', ar: 'لم يتم التأكيد', he: 'לא אושר' }),
  rule(CH, 'Rätsel gelöst', { en: 'Riddle solved', fr: 'Énigme résolue', uk: 'Загадку розгадано', ru: 'Загадка разгадана', ar: 'تم حل اللغز', he: 'החידה נפתרה' }),
  rule(SC, 'Termin abgesagt', { en: 'Event cancelled', fr: 'Rendez-vous annulé', uk: 'Подію скасовано', ru: 'Событие отменено', ar: 'تم إلغاء الموعد', he: 'האירוע בוטל' }),
  rule(SC, 'Termin verschoben', { en: 'Event rescheduled', fr: 'Rendez-vous déplacé', uk: 'Подію перенесено', ru: 'Событие перенесено', ar: 'تم تغيير الموعد', he: 'מועד האירוע השתנה' }),
  rule('crosspost', 'Weiterposten hat nicht geklappt', { en: 'Cross-posting failed', fr: 'Échec de la publication ailleurs', uk: 'Кроспостинг не вдався', ru: 'Кросспостинг не удался', ar: 'فشلت إعادة النشر', he: 'הפרסום ברשתות אחרות נכשל' }),
  rule(SC, 'Neue Frage zu {post}', { en: 'New question about {post}', fr: 'Nouvelle question sur {post}', uk: 'Нове запитання до {post}', ru: 'Новый вопрос к {post}', ar: 'سؤال جديد حول {post}', he: 'שאלה חדשה על {post}' }),
  rule('comments', 'Neuer Kommentar zu {post}', { en: 'New comment on {post}', fr: 'Nouveau commentaire sur {post}', uk: 'Новий коментар до {post}', ru: 'Новый комментарий к {post}', ar: 'تعليق جديد على {post}', he: 'תגובה חדשה על {post}' }),
  rule('groups', 'Neu in „Deiner Gruppe“', { en: 'New in your group', fr: 'Nouveau dans ton groupe', uk: 'Нове у твоїй групі', ru: 'Новое в твоей группе', ar: 'جديد في مجموعتك', he: 'חדש בקבוצה שלך' }),
  rule('groups', 'Neu in „{gruppe}“', { en: 'New in “{gruppe}”', fr: 'Nouveau dans « {gruppe} »', uk: 'Нове в «{gruppe}»', ru: 'Новое в «{gruppe}»', ar: 'جديد في «{gruppe}»', he: 'חדש ב־“{gruppe}”' }),
  rule(SC, 'Neu bei „{gruppe}“', { en: 'New from “{gruppe}”', fr: 'Nouveau chez « {gruppe} »', uk: 'Нове від «{gruppe}»', ru: 'Новое от «{gruppe}»', ar: 'جديد من «{gruppe}»', he: 'חדש מ־“{gruppe}”' }),
  rule(SC, 'Neuer Termin bei „{gruppe}“', { en: 'New event at “{gruppe}”', fr: 'Nouveau rendez-vous chez « {gruppe} »', uk: 'Нова подія у «{gruppe}»', ru: 'Новое событие у «{gruppe}»', ar: 'موعد جديد لدى «{gruppe}»', he: 'אירוע חדש ב־“{gruppe}”' }),
  rule('news', 'Neu: {text}', { en: 'New: {text}', fr: 'Nouveau : {text}', uk: 'Нове: {text}', ru: 'Новое: {text}', ar: 'جديد: {text}', he: 'חדש: {text}' }),
  rule('mentions', '{name} hat Dich erwähnt', { en: '{name} mentioned you', fr: '{name} t’a mentionné(e)', uk: '{name} згадав(-ла) тебе', ru: '{name} упомянул(а) тебя', ar: 'أشار إليك {name}', he: '{name} הזכיר/ה אותך' }),
  // Kalender nach Blatt G (Migration 20261230003000_kalender_mitteilungen): „Chorprobe um 16:00“, „Morgen: …“,
  // „Aus Familie: Jonas abholen“, Morgenübersicht „Du hast heute 5 Termine“. „Morgen:“ und „Aus“ vor „… um …“.
  rule(RM, 'Morgen: {ding} um {zeit}', { en: 'Tomorrow: {ding} at {zeit}', fr: 'Demain : {ding} à {zeit}', uk: 'Завтра: {ding} о {zeit}', ru: 'Завтра: {ding} в {zeit}', ar: 'غدًا: {ding} الساعة {zeit}', he: 'מחר: {ding} ב־{zeit}' }),
  rule(RM, 'Aus {gruppe}: {ding}', { en: 'From {gruppe}: {ding}', fr: 'De {gruppe} : {ding}', uk: 'З {gruppe}: {ding}', ru: 'Из {gruppe}: {ding}', ar: 'من {gruppe}: {ding}', he: 'מ־{gruppe}: {ding}' }),
  rule(RM, 'Du hast heute keine Termine', { en: 'No appointments today', fr: 'Aucun rendez-vous aujourd’hui', uk: 'Сьогодні в тебе немає зустрічей', ru: 'Сегодня у тебя нет встреч', ar: 'ليس لديك مواعيد اليوم', he: 'אין לך פגישות היום' }),
  rule(RM, 'Du hast heute einen Termin', { en: 'You have one appointment today', fr: 'Tu as un rendez-vous aujourd’hui', uk: 'Сьогодні в тебе одна зустріч', ru: 'Сегодня у тебя одна встреча', ar: 'لديك موعد واحد اليوم', he: 'יש לך פגישה אחת היום' }),
  rule(RM, 'Du hast heute {n} Termine', {
    en: (v) => `You have ${v.n} appointments today`,
    fr: (v) => `Tu as ${v.n} rendez-vous aujourd’hui`,
    uk: (v) => `Сьогодні в тебе ${plural('uk', v.n, { one: '{n} зустріч', few: '{n} зустрічі', many: '{n} зустрічей', other: '{n} зустрічі' })}`,
    ru: (v) => `Сегодня у тебя ${plural('ru', v.n, { one: '{n} встреча', few: '{n} встречи', many: '{n} встреч', other: '{n} встречи' })}`,
    ar: (v) => `لديك ${v.n} مواعيد اليوم`,
    he: (v) => `יש לך ${v.n} פגישות היום`,
  }),
  rule(RM, '{ding} um {zeit}', { en: '{ding} at {zeit}', fr: '{ding} à {zeit}', uk: '{ding} о {zeit}', ru: '{ding} в {zeit}', ar: '{ding} الساعة {zeit}', he: '{ding} ב־{zeit}' }),
  // Erinnerungen (`reminder_pushes_due`): „Morgen “ davor, „um“ oder „bis“, `capitalized` macht „Um“ und „Bis“
  rule(RM, 'Morgen um {zeit}: {ding}', { en: 'Tomorrow at {zeit}: {ding}', fr: 'Demain à {zeit} : {ding}', uk: 'Завтра о {zeit}: {ding}', ru: 'Завтра в {zeit}: {ding}', ar: 'غدًا الساعة {zeit}: {ding}', he: 'מחר ב־{zeit}: {ding}' }),
  rule(RM, 'Morgen bis {zeit}: {ding}', { en: 'Tomorrow by {zeit}: {ding}', fr: 'Demain avant {zeit} : {ding}', uk: 'Завтра до {zeit}: {ding}', ru: 'Завтра до {zeit}: {ding}', ar: 'غدًا قبل {zeit}: {ding}', he: 'מחר עד {zeit}: {ding}' }),
  rule(RM, 'Um {zeit}: {ding}', { en: 'At {zeit}: {ding}', fr: 'À {zeit} : {ding}', uk: 'О {zeit}: {ding}', ru: 'В {zeit}: {ding}', ar: 'الساعة {zeit}: {ding}', he: 'ב־{zeit}: {ding}' }),
  rule(RM, 'Bis {zeit}: {ding}', { en: 'By {zeit}: {ding}', fr: 'Avant {zeit} : {ding}', uk: 'До {zeit}: {ding}', ru: 'До {zeit}: {ding}', ar: 'قبل {zeit}: {ding}', he: 'עד {zeit}: {ding}' }),
];

// ---------------------------------------------------------------------------------------------------------------
// Texte
// ---------------------------------------------------------------------------------------------------------------
const MSG = 'messages';

const ruPeople = (n: string) => plural('ru', n, { one: '{n} человек', few: '{n} человека', many: '{n} человек', other: '{n} человека' });
const ukPeople = (n: string) => plural('uk', n, { one: '{n} людина', few: '{n} людини', many: '{n} людей', other: '{n} людини' });
const minutes: Record<L, (n: string) => string> = {
  en: (n) => `${n} minutes`,
  fr: (n) => `${n} minutes`,
  uk: (n) => plural('uk', n, { one: '{n} хвилину', few: '{n} хвилини', many: '{n} хвилин', other: '{n} хвилини' }),
  ru: (n) => plural('ru', n, { one: '{n} минуту', few: '{n} минуты', many: '{n} минут', other: '{n} минуты' }),
  ar: (n) => (Number(n) >= 3 && Number(n) <= 10 ? `${n} دقائق` : `${n} دقيقة`),
  he: (n) => `${n} דקות`,
};
const minutesLeft: Record<L, (n: string) => string> = {
  en: (n) => `${n} minutes left.`,
  fr: (n) => `Plus que ${n} minutes.`,
  uk: (n) => `${plural('uk', n, { one: 'Залишилася', other: 'Залишилося' })} ${minutes.uk(n).replace(/хвилину$/, 'хвилина')}.`,
  ru: (n) => `${plural('ru', n, { one: 'Осталась', other: 'Осталось' })} ${minutes.ru(n).replace(/минуту$/, 'минута')}.`,
  ar: (n) => `تبقّى ${minutes.ar(n)}.`,
  he: (n) => `נשארו ${n} דקות.`,
};

export const BODIES: Rule[] = [
  // Freundschaft und Gruppen
  rule(FR, '{name} ist jetzt im Team von {gruppe}.', { en: '{name} is now on the {gruppe} team.', fr: '{name} fait maintenant partie de l’équipe de {gruppe}.', uk: '{name} тепер у команді {gruppe}.', ru: '{name} теперь в команде {gruppe}.', ar: '{name} الآن في فريق {gruppe}.', he: '{name} עכשיו בצוות של {gruppe}.' }),
  rule(FR, 'Du bist jetzt in „{gruppe}“.', { en: 'You’re now in “{gruppe}”.', fr: 'Tu fais maintenant partie de « {gruppe} ».', uk: 'Тепер ти в «{gruppe}».', ru: 'Теперь ты в «{gruppe}».', ar: 'انضممت إلى «{gruppe}».', he: 'הצטרפת ל־“{gruppe}”.' }),
  rule(FR, '{name} lädt Dich in die Gruppe {gruppe} ein.', { en: '{name} invites you to the group {gruppe}.', fr: '{name} t’invite dans le groupe {gruppe}.', uk: '{name} запрошує тебе до групи {gruppe}.', ru: '{name} приглашает тебя в группу {gruppe}.', ar: 'يدعوك {name} إلى مجموعة {gruppe}.', he: '{name} מזמין/ה אותך לקבוצה {gruppe}.' }),
  rule(FR, '{name} möchte mit Dir befreundet sein.', { en: '{name} wants to be friends with you.', fr: '{name} t’a envoyé une demande d’ami.', uk: '{name} хоче додати тебе в друзі.', ru: '{name} хочет добавить тебя в друзья.', ar: 'يريد {name} أن يصبح صديقك.', he: '{name} רוצה להיות חבר/ה שלך.' }),
  rule(FR, '{name} hat Deine Einladung angenommen. Ihr seid jetzt befreundet.', { en: '{name} accepted your invitation. You’re now friends.', fr: '{name} a accepté ton invitation. Vous êtes maintenant amis.', uk: '{name} прийняв(-ла) твоє запрошення. Тепер ви друзі.', ru: '{name} принял(а) твоё приглашение. Теперь вы друзья.', ar: 'قبل {name} دعوتك. أنتما الآن صديقان.', he: '{name} קיבל/ה את ההזמנה שלך. עכשיו אתם חברים.' }),
  rule(FR, '{name} hat Deine Freundschaftsanfrage angenommen.', { en: '{name} accepted your friend request.', fr: '{name} a accepté ta demande d’ami.', uk: '{name} прийняв(-ла) твій запит у друзі.', ru: '{name} принял(а) твою заявку в друзья.', ar: 'قبل {name} طلب صداقتك.', he: '{name} אישר/ה את בקשת החברות שלך.' }),
  rule(FR, '{name} ist „{gruppe}“ beigetreten.', { en: '{name} joined “{gruppe}”.', fr: '{name} a rejoint « {gruppe} ».', uk: '{name} приєднався(-лася) до «{gruppe}».', ru: '{name} присоединился(-лась) к «{gruppe}».', ar: 'انضم {name} إلى «{gruppe}».', he: '{name} הצטרף/ה ל־“{gruppe}”.' }),
  rule(FR, '{name} möchte „{gruppe}“ beitreten.', { en: '{name} wants to join “{gruppe}”.', fr: '{name} souhaite rejoindre « {gruppe} ».', uk: '{name} хоче приєднатися до «{gruppe}».', ru: '{name} хочет вступить в «{gruppe}».', ar: 'يريد {name} الانضمام إلى «{gruppe}».', he: '{name} רוצה להצטרף ל־“{gruppe}”.' }),
  // Challenges
  rule(CH, '{name} hat {post} nicht als erledigt bestätigt: „{text}“', { en: '{name} didn’t confirm {post} as done: “{text}”', fr: '{name} n’a pas confirmé {post} comme réalisé : « {text} »', uk: '{name} не підтвердив(-ла) виконання {post}: «{text}»', ru: '{name} не подтвердил(а) выполнение {post}: «{text}»', ar: 'لم يؤكد {name} إنجاز {post}: «{text}»', he: '{name} לא אישר/ה ש־{post} בוצע: “{text}”' }),
  rule(CH, '{name} hat {post} angenommen.', { en: '{name} accepted {post}.', fr: '{name} a accepté {post}.', uk: '{name} прийняв(-ла) {post}.', ru: '{name} принял(а) {post}.', ar: 'قبل {name} {post}.', he: '{name} קיבל/ה את {post}.' }),
  rule(CH, '{name} hat {post} erledigt. Schau es Dir an.', { en: '{name} completed {post}. Take a look.', fr: '{name} a réalisé {post}. Jette un œil.', uk: '{name} виконав(-ла) {post}. Поглянь.', ru: '{name} выполнил(а) {post}. Посмотри.', ar: 'أنجز {name} {post}. ألقِ نظرة.', he: '{name} השלים/ה את {post}. כדאי להציץ.' }),
  rule(CH, '{post} ist bestätigt. Danke! {name} zahlt Dir jetzt die Coins.', { en: '{post} is confirmed. Thanks! {name} will now pay you the coins.', fr: '{post} est confirmé. Merci ! {name} va maintenant te verser la prime.', uk: '{post} підтверджено. Дякуємо! {name} тепер виплатить тобі винагороду.', ru: '{post} подтверждён. Спасибо! {name} теперь выплатит тебе вознаграждение.', ar: 'تم تأكيد {post}. شكرًا! سيدفع لك {name} المكافأة الآن.', he: '{post} אושר. תודה! {name} ישלם/תשלם לך עכשיו את הפרס.' }),
  rule(CH, '{post} ist bestätigt. Danke!', { en: '{post} is confirmed. Thanks!', fr: '{post} est confirmé. Merci !', uk: '{post} підтверджено. Дякуємо!', ru: '{post} подтверждён. Спасибо!', ar: 'تم تأكيد {post}. شكرًا!', he: '{post} אושר. תודה!' }),
  rule(CH, 'Die Coins für {post} sind angekommen.', { en: 'The coins for {post} have arrived.', fr: 'La prime pour {post} est arrivée.', uk: 'Винагорода за {post} надійшла.', ru: 'Вознаграждение за {post} получено.', ar: 'وصلت مكافأة {post}.', he: 'הפרס על {post} הגיע.' }),
  rule(CH, 'Die Coins für {post} sind unterwegs. Sind sie angekommen?', { en: 'The coins for {post} are on their way. Have they arrived?', fr: 'La prime pour {post} est en route. Est-elle arrivée ?', uk: 'Винагорода за {post} уже в дорозі. Вона надійшла?', ru: 'Вознаграждение за {post} уже в пути. Оно пришло?', ar: 'مكافأة {post} في الطريق. هل وصلت؟', he: 'הפרס על {post} בדרך. הוא הגיע?' }),
  rule(CH, '{name} möchte bei {post} mitmachen.', { en: '{name} wants to take part in {post}.', fr: '{name} souhaite participer à {post}.', uk: '{name} хоче взяти участь у {post}.', ru: '{name} хочет участвовать в {post}.', ar: 'يريد {name} المشاركة في {post}.', he: '{name} רוצה להשתתף ב־{post}.' }),
  rule(CH, '{name} macht bei {post} mit.', { en: '{name} is taking part in {post}.', fr: '{name} participe à {post}.', uk: '{name} бере участь у {post}.', ru: '{name} участвует в {post}.', ar: 'يشارك {name} في {post}.', he: '{name} משתתף/ת ב־{post}.' }),
  rule(CH, 'Du machst bei {post} mit.', { en: 'You’re taking part in {post}.', fr: 'Tu participes à {post}.', uk: 'Ти береш участь у {post}.', ru: 'Ты участвуешь в {post}.', ar: 'تمت إضافتك إلى {post}.', he: 'נרשמת ל־{post}.' }),
  rule(CH, 'Für {post} hat es diesmal nicht geklappt.', { en: 'It didn’t work out for {post} this time.', fr: 'Pour {post}, ça n’a pas marché cette fois.', uk: 'Цього разу з {post} не вийшло.', ru: 'В этот раз с {post} не получилось.', ar: 'لم ينجح الأمر هذه المرة مع {post}.', he: 'הפעם זה לא הסתדר עם {post}.' }),
  rule(CH, '{name} hat {post} gelöst. Schon {n} haben es geschafft.', {
    en: (v) => `${v.name} solved ${v.post}. ${v.n} people have solved it so far.`,
    fr: (v) => `${v.name} a résolu ${v.post}. Déjà ${v.n} personnes ont réussi.`,
    uk: (v) => `${v.name} розгадав(-ла) ${v.post}. Уже ${ukPeople(v.n)} ${plural('uk', v.n, { one: 'впоралася', other: 'впоралися' })}.`,
    ru: (v) => `${v.name} разгадал(а) ${v.post}. Уже ${ruPeople(v.n)} ${plural('ru', v.n, { one: 'справился', other: 'справились' })}.`,
    ar: (v) => `حلّ ${v.name} ${v.post}. نجح ${v.n} حتى الآن.`,
    he: (v) => `${v.name} פתר/ה את ${v.post}. כבר ${v.n} הצליחו.`,
  }),
  rule(CH, '{name} hat {post} gelöst.', { en: '{name} solved {post}.', fr: '{name} a résolu {post}.', uk: '{name} розгадав(-ла) {post}.', ru: '{name} разгадал(а) {post}.', ar: 'حلّ {name} {post}.', he: '{name} פתר/ה את {post}.' }),
  // Likes und Lob
  rule('likes', '{name} gefällt Dein Kommentar zu {post}.', { en: '{name} likes your comment on {post}.', fr: '{name} aime ton commentaire sur {post}.', uk: '{name} оцінив(-ла) твій коментар до {post}.', ru: '{name} оценил(а) твой комментарий к {post}.', ar: 'أعجب {name} بتعليقك على {post}.', he: '{name} אהב/ה את התגובה שלך על {post}.' }),
  rule('likes', '{name} und 1 anderen Person gefällt {post}.', { en: '{name} and 1 other person like {post}.', fr: '{name} et 1 autre personne aiment {post}.', uk: '{name} та ще 1 людина оцінили {post}.', ru: '{name} и ещё 1 человек оценили {post}.', ar: 'أعجب {name} وشخص آخر بـ{post}.', he: '{name} ועוד אדם אחד אהבו את {post}.' }),
  rule('likes', '{name} und {n} anderen gefällt {post}.', {
    en: '{name} and {n} others like {post}.',
    fr: '{name} et {n} autres personnes aiment {post}.',
    uk: (v) => `${v.name} та ще ${ukPeople(v.n)} оцінили ${v.post}.`,
    ru: (v) => `${v.name} и ещё ${ruPeople(v.n)} оценили ${v.post}.`,
    ar: '{name} و{n} آخرون أعجبوا بـ{post}.',
    he: '{name} ועוד {n} אחרים אהבו את {post}.',
  }),
  rule('likes', '{name} gefällt {post}.', { en: '{name} likes {post}.', fr: '{name} aime {post}.', uk: '{name} оцінив(-ла) {post}.', ru: '{name} оценил(а) {post}.', ar: 'أعجب {name} بـ{post}.', he: '{name} אהב/ה את {post}.' }),
  rule('likes', '{name} zollt Dir Lob.', { en: '{name} gave you praise.', fr: '{name} t’adresse des éloges.', uk: '{name} хвалить тебе.', ru: '{name} хвалит тебя.', ar: 'يثني عليك {name}.', he: '{name} שולח/ת לך שבחים.' }),
  // Kommentar nur mit Bild (`push_on_comment`, `push_on_showcase_comment`)
  rule(['comments', SC], '{name}: Bild', { en: '{name}: Picture', fr: '{name} : Image', uk: '{name}: Фото', ru: '{name}: Фото', ar: '{name}: صورة', he: '{name}: תמונה' }),
  // Neuer Post ohne Titel und Text (`push_on_new_post`)
  rule(['groups', SC], 'Neuer Post von {name}', { en: 'New post from {name}', fr: 'Nouvelle publication de {name}', uk: 'Новий допис від {name}', ru: 'Новый пост от {name}', ar: 'منشور جديد من {name}', he: 'פוסט חדש מ־{name}' }),
  // Schaufenster
  rule(SC, '„{text}“ am {datum} um {zeit} fällt aus.', { en: '“{text}” on {datum} at {zeit} is cancelled.', fr: '« {text} » du {datum} à {zeit} est annulé.', uk: '«{text}» {datum} о {zeit} скасовано.', ru: '«{text}» {datum} в {zeit} отменяется.', ar: 'تم إلغاء «{text}» يوم {datum} الساعة {zeit}.', he: '“{text}” ב־{datum} ב־{zeit} בוטל.' }),
  rule(SC, '„{text}“ ist jetzt am {datum} um {zeit}.', { en: '“{text}” is now on {datum} at {zeit}.', fr: '« {text} » a maintenant lieu le {datum} à {zeit}.', uk: '«{text}» тепер {datum} о {zeit}.', ru: '«{text}» теперь {datum} в {zeit}.', ar: '«{text}» الآن يوم {datum} الساعة {zeit}.', he: '“{text}” עכשיו ב־{datum} ב־{zeit}.' }),
  rule(SC, '{text}, {datum} um {zeit}', { en: '{text}, {datum} at {zeit}', fr: '{text}, {datum} à {zeit}', uk: '{text}, {datum} о {zeit}', ru: '{text}, {datum} в {zeit}', ar: '{text}، {datum} الساعة {zeit}', he: '{text}, {datum} ב־{zeit}' }),
  rule(SC, '{name} folgt jetzt „{gruppe}“.', { en: '{name} now follows “{gruppe}”.', fr: '{name} suit maintenant « {gruppe} ».', uk: '{name} тепер стежить за «{gruppe}».', ru: '{name} теперь подписан(а) на «{gruppe}».', ar: 'يتابع {name} الآن «{gruppe}».', he: '{name} עוקב/ת עכשיו אחרי “{gruppe}”.' }),
  rule(SC, '{name} möchte „{gruppe}“ folgen.', { en: '{name} wants to follow “{gruppe}”.', fr: '{name} souhaite suivre « {gruppe} ».', uk: '{name} хоче стежити за «{gruppe}».', ru: '{name} хочет подписаться на «{gruppe}».', ar: 'يريد {name} متابعة «{gruppe}».', he: '{name} רוצה לעקוב אחרי “{gruppe}”.' }),
  rule(SC, 'Du folgst jetzt „{gruppe}“.', { en: 'You now follow “{gruppe}”.', fr: 'Tu suis maintenant « {gruppe} ».', uk: 'Тепер ти стежиш за «{gruppe}».', ru: 'Теперь ты подписан(а) на «{gruppe}».', ar: 'بدأت متابعة «{gruppe}».', he: 'התחלת לעקוב אחרי “{gruppe}”.' }),
  // Weiterposten und Moderation
  rule('crosspost', '{post} ist nicht bei {plattform} angekommen.', { en: '{post} didn’t reach {plattform}.', fr: '{post} n’est pas arrivé sur {plattform}.', uk: 'Не вдалося опублікувати {post} у {plattform}.', ru: 'Не удалось опубликовать {post} в {plattform}.', ar: 'لم يصل {post} إلى {plattform}.', he: '{post} לא הגיע ל־{plattform}.' }),
  rule('moderation', 'Ein Post wurde gemeldet: {grund}.', { en: 'A post was reported: {grund}.', fr: 'Une publication a été signalée : {grund}.', uk: 'На допис поскаржилися: {grund}.', ru: 'На пост пожаловались: {grund}.', ar: 'تم الإبلاغ عن منشور: {grund}.', he: 'דווח על פוסט: {grund}.' }),
  rule('moderation', '{name} wurde gemeldet: {grund}.', { en: '{name} was reported: {grund}.', fr: '{name} a fait l’objet d’un signalement : {grund}.', uk: 'На {name} поскаржилися: {grund}.', ru: 'На {name} пожаловались: {grund}.', ar: 'تم الإبلاغ عن {name}: {grund}.', he: 'דווח על {name}: {grund}.' }),
  // Nachrichten: Titel ist der Name, der Text beginnt klein (`push_on_message`). Echte Nachrichten bleiben, wie sie sind.
  rule(MSG, 'hat Dir geschrieben.', { en: 'sent you a message.', fr: 't’a envoyé un message.', uk: 'надіслав(-ла) тобі повідомлення.', ru: 'написал(а) тебе.', ar: 'أرسل لك رسالة.', he: 'שלח/ה לך הודעה.' }),
  rule(MSG, 'hat Dir ein Bild geschickt.', { en: 'sent you a picture.', fr: 't’a envoyé une image.', uk: 'надіслав(-ла) тобі фото.', ru: 'отправил(а) тебе фото.', ar: 'أرسل لك صورة.', he: 'שלח/ה לך תמונה.' }),
  rule(MSG, 'hat Dir eine Datei geschickt.', { en: 'sent you a file.', fr: 't’a envoyé un fichier.', uk: 'надіслав(-ла) тобі файл.', ru: 'отправил(а) тебе файл.', ar: 'أرسل لك ملفًا.', he: 'שלח/ה לך קובץ.' }),
  rule(MSG, 'hat Dir einen Post geschickt: {post}.', { en: 'sent you a post: {post}.', fr: 't’a envoyé une publication : {post}.', uk: 'надіслав(-ла) тобі допис: {post}.', ru: 'отправил(а) тебе пост: {post}.', ar: 'أرسل لك منشورًا: {post}.', he: 'שלח/ה לך פוסט: {post}.' }),
  rule(MSG, 'hat Dir einen Post geschickt.', { en: 'sent you a post.', fr: 't’a envoyé une publication.', uk: 'надіслав(-ла) тобі допис.', ru: 'отправил(а) тебе пост.', ar: 'أرسل لك منشورًا.', he: 'שלח/ה לך פוסט.' }),
  // Erinnerungen (`reminder_pushes_due`); „ Ort: ….“ dahinter übersetzt `translateBody` getrennt
  rule(RM, 'In 15 Minuten.', { en: 'In 15 minutes.', fr: 'Dans 15 minutes.', uk: 'Через 15 хвилин.', ru: 'Через 15 минут.', ar: 'بعد 15 دقيقة.', he: 'בעוד 15 דקות.' }),
  rule(RM, 'In einer Stunde.', { en: 'In an hour.', fr: 'Dans une heure.', uk: 'Через годину.', ru: 'Через час.', ar: 'بعد ساعة.', he: 'בעוד שעה.' }),
  rule(RM, 'In drei Stunden.', { en: 'In three hours.', fr: 'Dans trois heures.', uk: 'Через три години.', ru: 'Через три часа.', ar: 'بعد ثلاث ساعات.', he: 'בעוד שלוש שעות.' }),
  rule(RM, 'Morgen ist es so weit.', { en: 'It’s tomorrow.', fr: 'C’est demain.', uk: 'Це вже завтра.', ru: 'Это уже завтра.', ar: 'الموعد غدًا.', he: 'זה מחר.' }),
  // Gibt die Anreise den Ausschlag (Blatt G); der Satz zur Anreise dahinter steht in TRAVEL
  rule(RM, 'Dein nächster Termin.', { en: 'Your next appointment.', fr: 'Ton prochain rendez-vous.', uk: 'Твоя наступна зустріч.', ru: 'Твоя следующая встреча.', ar: 'موعدك التالي.', he: 'הפגישה הבאה שלך.' }),
  rule(RM, 'In {n} Minuten.', {
    en: (v) => `In ${minutes.en(v.n)}.`,
    fr: (v) => `Dans ${minutes.fr(v.n)}.`,
    uk: (v) => `Через ${minutes.uk(v.n)}.`,
    ru: (v) => `Через ${minutes.ru(v.n)}.`,
    ar: (v) => `بعد ${minutes.ar(v.n)}.`,
    he: (v) => `בעוד ${minutes.he(v.n)}.`,
  }),
  rule(RM, 'Noch 15 Minuten Zeit.', { en: '15 minutes left.', fr: 'Plus que 15 minutes.', uk: 'Залишилося 15 хвилин.', ru: 'Осталось 15 минут.', ar: 'تبقّى 15 دقيقة.', he: 'נשארו 15 דקות.' }),
  rule(RM, 'Noch eine Stunde Zeit.', { en: 'One hour left.', fr: 'Plus qu’une heure.', uk: 'Залишилася година.', ru: 'Остался час.', ar: 'تبقّت ساعة.', he: 'נשארה שעה.' }),
  rule(RM, 'Noch drei Stunden Zeit.', { en: 'Three hours left.', fr: 'Plus que trois heures.', uk: 'Залишилося три години.', ru: 'Осталось три часа.', ar: 'تبقّت ثلاث ساعات.', he: 'נשארו שלוש שעות.' }),
  rule(RM, 'Noch einen Tag Zeit.', { en: 'One day left.', fr: 'Plus qu’un jour.', uk: 'Залишився день.', ru: 'Остался день.', ar: 'تبقّى يوم.', he: 'נשאר יום.' }),
  rule(RM, 'Noch {n} Minuten Zeit.', {
    en: (v) => minutesLeft.en(v.n),
    fr: (v) => minutesLeft.fr(v.n),
    uk: (v) => minutesLeft.uk(v.n),
    ru: (v) => minutesLeft.ru(v.n),
    ar: (v) => minutesLeft.ar(v.n),
    he: (v) => minutesLeft.he(v.n),
  }),
  // Termin aus einem eingebundenen Kalender (Maria, 2026-12-28: „Aus Josefs Family“): nennt, woher er kommt. Steht vor
  // der Regel für Schaufenster, sonst fängt die den Kalendernamen mit „Aus“ ein.
  rule(RM, 'Aus {gruppe}, in einer Stunde.', { en: 'From {gruppe}, in an hour.', fr: 'De {gruppe}, dans une heure.', uk: 'З {gruppe}, через годину.', ru: 'Из {gruppe}, через час.', ar: 'من {gruppe}، بعد ساعة.', he: 'מ־{gruppe}, בעוד שעה.' }),
  rule(RM, '{gruppe}, in einer Stunde.', { en: '{gruppe}, in an hour.', fr: '{gruppe}, dans une heure.', uk: '{gruppe}, через годину.', ru: '{gruppe}, через час.', ar: '{gruppe}، بعد ساعة.', he: '{gruppe}, בעוד שעה.' }),
  // Der Kater schubst (`kater_schubser_texte`, Migration 20261223000100). Der Kater ist männlich (Glossar).
  rule(RM, '{ding}: {stand} diese Woche. Heute wäre gut.', { en: '{ding}: {stand} this week. Today would be good.', fr: '{ding} : {stand} cette semaine. Aujourd’hui, ce serait bien.', uk: '{ding}: {stand} цього тижня. Сьогодні було б добре.', ru: '{ding}: {stand} на этой неделе. Сегодня было бы неплохо.', ar: '{ding}: {stand} هذا الأسبوع. اليوم سيكون مناسبًا.', he: '{ding}: {stand} השבוע. היום יהיה טוב.' }),
  rule(RM, '{ding}: {stand} diese Woche. Heute passt es noch rein.', { en: '{ding}: {stand} this week. There’s still room for it today.', fr: '{ding} : {stand} cette semaine. Ça rentre encore aujourd’hui.', uk: '{ding}: {stand} цього тижня. Сьогодні ще можна встигнути.', ru: '{ding}: {stand} на этой неделе. Сегодня ещё можно успеть.', ar: '{ding}: {stand} هذا الأسبوع. ما زال هناك وقت له اليوم.', he: '{ding}: {stand} השבוע. היום זה עוד נכנס.' }),
  rule(RM, 'Kurzer Stand: {ding}, {stand} diese Woche.', { en: 'Quick update: {ding}, {stand} this week.', fr: 'Petit point : {ding}, {stand} cette semaine.', uk: 'Коротко: {ding}, {stand} цього тижня.', ru: 'Коротко: {ding}, {stand} на этой неделе.', ar: 'باختصار: {ding}، {stand} هذا الأسبوع.', he: 'עדכון קצר: {ding}, {stand} השבוע.' }),
  rule(RM, '{ding}, {stand}. Ich behalte es im Auge.', { en: '{ding}, {stand}. I’m keeping an eye on it.', fr: '{ding}, {stand}. Je garde un œil dessus.', uk: '{ding}, {stand}. Я стежу.', ru: '{ding}, {stand}. Я слежу.', ar: '{ding}، {stand}. أنا أراقب.', he: '{ding}, {stand}. אני עוקב.' }),
  rule(RM, '{ding}, immer noch {stand}. Ich sag nichts. Ich schau nur.', { en: '{ding}, still {stand}. I’m not saying anything. Just looking.', fr: '{ding}, toujours {stand}. Je ne dis rien. Je regarde.', uk: '{ding}, досі {stand}. Я нічого не кажу. Просто дивлюся.', ru: '{ding}, всё ещё {stand}. Я молчу. Просто смотрю.', ar: '{ding}، ما زال {stand}. لن أقول شيئًا. أنا أنظر فقط.', he: '{ding}, עדיין {stand}. אני לא אומר כלום. רק מסתכל.' }),
  rule(RM, '{ding}: {stand}. Die Woche wird nicht länger, ich hab nachgezählt.', { en: '{ding}: {stand}. The week isn’t getting any longer, I counted.', fr: '{ding} : {stand}. La semaine ne va pas s’allonger, j’ai compté.', uk: '{ding}: {stand}. Тиждень довшим не стане, я перерахував.', ru: '{ding}: {stand}. Неделя длиннее не станет, я пересчитал.', ar: '{ding}: {stand}. الأسبوع لن يطول، لقد عددت.', he: '{ding}: {stand}. השבוע לא נהיה ארוך יותר, ספרתי.' }),
  rule(RM, '{ding}, {stand}. Ich hab schon drei Nickerchen gemacht. Du bist dran.', { en: '{ding}, {stand}. I’ve already had three naps. Your turn.', fr: '{ding}, {stand}. J’ai déjà fait trois siestes. À toi.', uk: '{ding}, {stand}. Я вже тричі подрімав. Твоя черга.', ru: '{ding}, {stand}. Я уже трижды вздремнул. Твоя очередь.', ar: '{ding}، {stand}. أخذت ثلاث قيلولات بالفعل. دورك الآن.', he: '{ding}, {stand}. כבר עשיתי שלוש תנומות. תורך.' }),
  rule(RM, '{ding}, {stand}. Ich erzähl es nicht weiter. Noch nicht.', { en: '{ding}, {stand}. I won’t tell anyone. Not yet.', fr: '{ding}, {stand}. Je ne le dirai à personne. Pas encore.', uk: '{ding}, {stand}. Я нікому не скажу. Поки що.', ru: '{ding}, {stand}. Я никому не скажу. Пока.', ar: '{ding}، {stand}. لن أخبر أحدًا. ليس بعد.', he: '{ding}, {stand}. לא אספר לאף אחד. עוד לא.' }),
  rule(RM, 'Noch offen: {liste}. Abhaken oder auf morgen?', { en: 'Still open: {liste}. Tick off or move to tomorrow?', fr: 'Encore ouvert : {liste}. Cocher ou reporter à demain ?', uk: 'Ще відкрито: {liste}. Позначити чи на завтра?', ru: 'Ещё открыто: {liste}. Отметить или на завтра?', ar: 'ما زال مفتوحًا: {liste}. تشطبه أم تؤجله للغد؟', he: 'עוד פתוח: {liste}. לסמן או להעביר למחר?' }),
  rule(RM, 'Heute noch offen: {liste}.', { en: 'Still open today: {liste}.', fr: 'Encore ouvert aujourd’hui : {liste}.', uk: 'Сьогодні ще відкрито: {liste}.', ru: 'Сегодня ещё открыто: {liste}.', ar: 'ما زال مفتوحًا اليوم: {liste}.', he: 'עוד פתוח היום: {liste}.' }),
  rule(RM, 'Kurz vor Feierabend: {liste}. Was davon ist schon erledigt?', { en: 'Almost the end of the day: {liste}. Which of these are already done?', fr: 'Bientôt la fin de la journée : {liste}. Qu’est-ce qui est déjà fait ?', uk: 'Майже кінець дня: {liste}. Що з цього вже зроблено?', ru: 'Почти конец дня: {liste}. Что из этого уже сделано?', ar: 'قرب نهاية اليوم: {liste}. ما الذي أنجزته منها؟', he: 'כמעט סוף היום: {liste}. מה מזה כבר בוצע?' }),
];

/** Einträge im Tagesplan (`reminder_day_plan`), mit „, “ verbunden */
const PLAN_ITEMS: Rule[] = [
  rule(RM, '{ding} (noch {n}× diese Woche)', { en: '{ding} ({n}× more this week)', fr: '{ding} (encore {n}× cette semaine)', uk: '{ding} (ще {n}× цього тижня)', ru: '{ding} (ещё {n}× на этой неделе)', ar: '{ding} ({n}× أخرى هذا الأسبوع)', he: '{ding} (עוד {n}× השבוע)' }),
  rule(RM, '{ding} um {zeit}', { en: '{ding} at {zeit}', fr: '{ding} à {zeit}', uk: '{ding} о {zeit}', ru: '{ding} в {zeit}', ar: '{ding} الساعة {zeit}', he: '{ding} ב־{zeit}' }),
  rule(RM, '{ding} bis {zeit}', { en: '{ding} by {zeit}', fr: '{ding} avant {zeit}', uk: '{ding} до {zeit}', ru: '{ding} до {zeit}', ar: '{ding} قبل {zeit}', he: '{ding} עד {zeit}' }),
];
const DAY_PLAN_TITLE = 'Heute in Deiner Routine';

/** Satz zur Anreise hinter dem Vorlauf (`push_travel_text`): Verkehrsmittel, „ca.“ bei geschätzter Zeit */
const TRAVEL_MODES: [string, Record<L, string>][] = [
  ['Mit dem Fahrrad', { en: 'By bike it takes you', fr: 'À vélo, il te faut', uk: 'На велосипеді тобі потрібно', ru: 'На велосипеде тебе нужно', ar: 'بالدراجة تحتاج', he: 'באופניים זה לוקח לך' }],
  ['Mit den Öffentlichen', { en: 'By public transport it takes you', fr: 'En transports en commun, il te faut', uk: 'Громадським транспортом тобі потрібно', ru: 'На общественном транспорте тебе нужно', ar: 'بالمواصلات العامة تحتاج', he: 'בתחבורה ציבורית זה לוקח לך' }],
  ['Mit dem Auto', { en: 'By car it takes you', fr: 'En voiture, il te faut', uk: 'На машині тобі потрібно', ru: 'На машине тебе нужно', ar: 'بالسيارة تحتاج', he: 'ברכב זה לוקח לך' }],
  ['Zu Fuß', { en: 'On foot it takes you', fr: 'À pied, il te faut', uk: 'Пішки тобі потрібно', ru: 'Пешком тебе нужно', ar: 'سيرًا على الأقدام تحتاج', he: 'ברגל זה לוקח לך' }],
];
const ABOUT: Record<L, string> = { en: 'about ', fr: 'environ ', uk: 'близько ', ru: 'примерно ', ar: 'حوالي ', he: 'בערך ' };
const TRAVEL: Rule[] = TRAVEL_MODES.flatMap(([de, t]) =>
  [false, true].map((about) =>
    rule(RM, `${de} brauchst Du ${about ? 'ca. ' : ''}{n} Minuten.`, Object.fromEntries(
      OTHER.map((l) => [l, (v: Vals) => `${t[l]} ${about ? ABOUT[l] : ''}${minutes[l](v.n)}.`]),
    ) as Tr),
  ),
);

/** Morgenübersicht (`reminder_day_overview`): erster Satz, dann „Und Du hast vor: …“ mit Einträgen wie PLAN_ITEMS */
const DAY_FIRST: Rule[] = [
  rule(RM, 'Dein erster Termin ist schon um {zeit} (oh je!).', { en: 'Your first appointment is already at {zeit} (oh dear!).', fr: 'Ton premier rendez-vous est déjà à {zeit} (aïe !).', uk: 'Твоя перша зустріч уже о {zeit} (ой-ой!).', ru: 'Твоя первая встреча уже в {zeit} (ой-ой!).', ar: 'موعدك الأول مبكر، الساعة {zeit} (يا للهول!).', he: 'הפגישה הראשונה שלך כבר ב־{zeit} (אוי ואבוי!).' }),
  rule(RM, 'Dein erster Termin ist um {zeit}.', { en: 'Your first appointment is at {zeit}.', fr: 'Ton premier rendez-vous est à {zeit}.', uk: 'Твоя перша зустріч о {zeit}.', ru: 'Твоя первая встреча в {zeit}.', ar: 'موعدك الأول الساعة {zeit}.', he: 'הפגישה הראשונה שלך ב־{zeit}.' }),
  rule(RM, 'Dein einziger Termin heute ist um {zeit}.', { en: 'Your only appointment today is at {zeit}.', fr: 'Ton seul rendez-vous aujourd’hui est à {zeit}.', uk: 'Твоя єдина зустріч сьогодні о {zeit}.', ru: 'Твоя единственная встреча сегодня в {zeit}.', ar: 'موعدك الوحيد اليوم الساعة {zeit}.', he: 'הפגישה היחידה שלך היום ב־{zeit}.' }),
];
const DAY_PLANS: Record<'and' | 'alone', { de: string; t: Record<L, string> }> = {
  and: { de: ' Und Du hast vor: ', t: { en: ' And you plan to: ', fr: ' Et tu prévois : ', uk: ' І ти плануєш: ', ru: ' И ты планируешь: ', ar: ' وتنوي: ', he: ' ובתוכנית שלך: ' } },
  alone: { de: 'Du hast vor: ', t: { en: 'You plan to: ', fr: 'Tu prévois : ', uk: 'Ти плануєш: ', ru: 'Ты планируешь: ', ar: 'تنوي: ', he: 'בתוכנית שלך: ' } },
};
/** Vorlagen der Morgenübersicht für die Prüfung der Bausteine (tests/pushTexte.test.ts) */
const DAY_TEMPLATES: Rule[] = [
  ...DAY_FIRST,
  rule(RM, 'Und Du hast vor: {liste}.', { en: '', fr: '', uk: '', ru: '', ar: '', he: '' }),
  rule(RM, 'Du hast vor: {liste}.', { en: '', fr: '', uk: '', ru: '', ar: '', he: '' }),
];
const listOf = (lang: L, items: string) =>
  items
    .split(', ')
    .map((item) => apply(PLAN_ITEMS, lang, RM, item) ?? item)
    .join(lang === 'ar' ? '، ' : ', ');

const PLACE: Record<L, string> = { en: ' Place: {ort}.', fr: ' Lieu : {ort}.', uk: ' Місце: {ort}.', ru: ' Место: {ort}.', ar: ' المكان: {ort}.', he: ' מקום: {ort}.' };

// ---------------------------------------------------------------------------------------------------------------
// Werte der Platzhalter
// ---------------------------------------------------------------------------------------------------------------
const QUOTES: Record<L, [string, string]> = { en: ['“', '”'], fr: ['« ', ' »'], uk: ['«', '»'], ru: ['«', '»'], ar: ['«', '»'], he: ['“', '”'] };
/** Ersatzwörter der SQL-Funktionen: `push_title` („Dein Post“), `push_name` („Jemand“), Weiterposten („Termin“) */
const FALLBACK: Record<string, Record<L, string>> = {
  'Dein Post': { en: 'Your post', fr: 'Ta publication', uk: 'Твій допис', ru: 'Твой пост', ar: 'منشورك', he: 'הפוסט שלך' },
  Termin: { en: 'Event', fr: 'Rendez-vous', uk: 'Подія', ru: 'Событие', ar: 'موعد', he: 'אירוע' },
  Jemand: { en: 'Someone', fr: 'Quelqu’un', uk: 'Хтось', ru: 'Кто-то', ar: 'شخص ما', he: 'מישהו' },
};
/** `push_report_reason`, wie in der Moderation der App */
const REASONS: Record<string, Record<L, string>> = {
  Diskriminierung: { en: 'Discrimination', fr: 'Discrimination', uk: 'Дискримінація', ru: 'Дискриминация', ar: 'تمييز', he: 'אפליה' },
  'Belästigung oder Bedrohung': { en: 'Harassment or threats', fr: 'Harcèlement ou menaces', uk: 'Домагання чи погрози', ru: 'Домогательства или угрозы', ar: 'تحرّش أو تهديد', he: 'הטרדה או איומים' },
  Gewalt: { en: 'Violence', fr: 'Violence', uk: 'Насильство', ru: 'Насилие', ar: 'عنف', he: 'אלימות' },
  'Gefährliche Aufgabe': { en: 'Dangerous task', fr: 'Tâche dangereuse', uk: 'Небезпечне завдання', ru: 'Опасное задание', ar: 'مهمة خطرة', he: 'משימה מסוכנת' },
  Rechtswidrig: { en: 'Illegal', fr: 'Illégal', uk: 'Незаконне', ru: 'Противоправное', ar: 'غير قانوني', he: 'לא חוקי' },
  'Coins nicht gezahlt': { en: 'Coins not paid', fr: 'Prime non payée', uk: 'Винагороду не сплачено', ru: 'Вознаграждение не выплачено', ar: 'لم تُدفع المكافأة', he: 'הפרס לא שולם' },
  'Unfreundlich oder bedrohlich': { en: 'Unfriendly or threatening', fr: 'Inamical ou menaçant', uk: 'Неприязно чи загрозливо', ru: 'Недружелюбно или угрожающе', ar: 'غير ودّي أو مهدِّد', he: 'לא ידידותי או מאיים' },
  Spam: { en: 'Spam', fr: 'Spam', uk: 'Спам', ru: 'Спам', ar: 'رسائل مزعجة', he: 'ספאם' },
  'Etwas anderes': { en: 'Something else', fr: 'Autre chose', uk: 'Щось інше', ru: 'Что-то другое', ar: 'شيء آخر', he: 'משהו אחר' },
};
const OF: Record<L, string> = { en: 'of', fr: 'sur', uk: 'з', ru: 'из', ar: 'من', he: 'מתוך' };

/** „24.12.“ → „24 December“, „24 décembre“ … (ohne Jahr, die SQL-Fassung hat keins) */
function date(lang: L, ddmm: string): string {
  const [d, m] = ddmm.split('.').map(Number);
  const locale = lang === 'ar' ? 'ar-u-nu-latn' : lang;
  try {
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(Date.UTC(2000, m - 1, d));
  } catch {
    return ddmm;
  }
}

function value(lang: L, key: string, raw: string): string {
  switch (key) {
    case 'post': {
      const [open, close] = QUOTES[lang];
      return `${open}${FALLBACK[raw]?.[lang] ?? raw}${close}`;
    }
    case 'name':
      return FALLBACK[raw]?.[lang] ?? raw;
    case 'grund':
      return REASONS[raw]?.[lang] ?? raw;
    case 'datum':
      return date(lang, raw);
    case 'stand':
      return raw.replace(' von ', ` ${OF[lang]} `);
    default:
      return raw;
  }
}

function apply(rules: Rule[], lang: L, category: string, text: string): string | null {
  for (const r of rules) {
    if (!r.cats.includes(category)) continue;
    const m = r.re.exec(text);
    if (!m) continue;
    const vals: Vals = {};
    r.keys.forEach((k, i) => (vals[k] = value(lang, k, m[i + 1])));
    const out = r.t[lang];
    return typeof out === 'function' ? out(vals) : out.replace(/\{(\w+)\}/g, (_, k: string) => vals[k] ?? '');
  }
  return null;
}

function translateBody(lang: L, category: string, title: string, body: string): string {
  if (!body) return body;
  // Tagesplan: Liste der Einträge; was keinem Muster entspricht (Termine ohne Uhrzeit), bleibt
  if (category === RM && title === DAY_PLAN_TITLE) {
    return body
      .split(', ')
      .map((item) => apply(PLAN_ITEMS, lang, category, item) ?? item)
      .join(lang === 'ar' ? '، ' : ', ');
  }
  // Morgenübersicht (Blatt G): erster Satz, dann „Und Du hast vor: …“
  if (category === RM && /^Du hast heute /.test(title)) {
    const m = /^(Dein [^(]*?(?:\(oh je!\))?\.)?(?:( Und Du hast vor: |Du hast vor: )(.+)\.)?$/s.exec(body);
    if (m && (m[1] || m[3])) {
      const first = m[1] ? apply(DAY_FIRST, lang, category, m[1]) : '';
      if (first !== null) {
        const plans = m[3] ? DAY_PLANS[m[2] === DAY_PLANS.and.de ? 'and' : 'alone'].t[lang] + listOf(lang, m[3]) + '.' : '';
        return first + plans;
      }
    }
    return body;
  }
  const direct = apply(BODIES, lang, category, body);
  if (direct !== null) return direct;
  // Erinnerung mit Anreise und Ort: „Dein nächster Termin. Mit dem Fahrrad brauchst Du 12 Minuten. Ort: Küche.“
  if (category === RM) {
    const place = /^(.*) Ort: (.+)\.$/s.exec(body);
    const rest = place ? place[1] : body;
    const placeText = place ? PLACE[lang].replace('{ort}', place[2]) : '';
    const travel = /^(.*?) ((?:Mit dem Fahrrad|Mit den Öffentlichen|Mit dem Auto|Zu Fuß) brauchst Du .+)$/s.exec(rest);
    const head = apply(BODIES, lang, category, travel ? travel[1] : rest);
    const way = travel ? apply(TRAVEL, lang, category, travel[2]) : '';
    if (head !== null && way !== null && (place || travel)) return head + (travel ? ' ' + way : '') + placeText;
  }
  return body;
}

/**
 * Titel und Text einer Zeile aus `push_outbox` in der Sprache des Geräts. Deutsch, eine unbekannte Sprache und
 * alles ohne Vorlage kommen unverändert zurück.
 */
export function translatePush(
  lang: string | null | undefined,
  category: string,
  title: string,
  body: string,
): { title: string; body: string } {
  if (!lang || lang === 'de' || !(OTHER as readonly string[]).includes(lang)) return { title, body };
  const l = lang as L;
  return {
    title: apply(TITLES, l, category, title) ?? title,
    body: translateBody(l, category, title, body),
  };
}

/** Für den Test: alle deutschen Vorlagen je Teil */
export const TEMPLATES = {
  titles: TITLES.map((r) => ({ de: r.de, cats: r.cats })),
  bodies: [...BODIES, ...PLAN_ITEMS, ...TRAVEL, ...DAY_TEMPLATES].map((r) => ({ de: r.de, cats: r.cats })),
  matches: (part: 'title' | 'body', category: string, text: string) =>
    (part === 'title' ? TITLES : [...BODIES, ...PLAN_ITEMS, ...TRAVEL, ...DAY_TEMPLATES]).some((r) => r.cats.includes(category) && r.re.test(text)),
};

/** Für den Test: Ersatzwörter und Meldegründe, die einzeln übersetzt werden */
export const KNOWN_WORDS = [...Object.keys(FALLBACK), ...Object.keys(REASONS)];

// Service Worker der Web-App (Daria, 2026-11-16): nur für Push-Nachrichten. Er speichert nichts zwischen,
// die App lädt immer frisch vom Server. Die Edge Function `push` schickt { title, body, url, tag }.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// Knöpfe bei Terminen mit Ort (Maria, 2026-12-28: „in Google Maps öffnen, eine Option. In KiezCoins öffnen oder Termin
// anzeigen, die andere Option“). Gleiche Zuordnung wie pushCategory in src/data/pushTarget.ts. Chrome und Edge zeigen
// sie, Safari und Firefox lassen sie weg; Tippen auf die Mitteilung führt überall zum Termin.
const LABELS = {
  de: ['Termin anzeigen', 'In Google Maps öffnen'],
  en: ['Show appointment', 'Open in Google Maps'],
  fr: ['Afficher le rendez-vous', 'Ouvrir dans Google Maps'],
  uk: ['Показати зустріч', 'Відкрити в Google Maps'],
  ru: ['Показать встречу', 'Открыть в Google Maps'],
  ar: ['عرض الموعد', 'افتح في خرائط Google'],
  he: ['הצג את הפגישה', 'פתח ב־Google Maps'],
};
function placeOf(url) {
  const m = /[?&]ort=([^&#]+)/.exec(url);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1].replace(/\+/g, ' ')).trim() || null;
  } catch (e) {
    return null;
  }
}
function actionsFor(data, url) {
  if (typeof data.tag !== 'string' || data.tag.indexOf('reminders-') !== 0 || !placeOf(url)) return [];
  const lang = String(data.lang || (self.navigator && self.navigator.language) || 'de').slice(0, 2);
  const [show, maps] = LABELS[lang] || LABELS.de;
  return /^\/routine(?:[?#]|$)/i.test(url) ? [{ action: 'zeigen', title: show }, { action: 'karte', title: maps }] : [{ action: 'karte', title: maps }];
}

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { body: event.data ? event.data.text() : '' };
  }
  const url = typeof data.url === 'string' ? data.url : '/';
  const chat = /^\/chat\/([0-9a-f-]{36})(?:[?#]|$)/i.exec(url);
  // Keine Nachricht, solange ein Chat sichtbar offen ist (Maria, 2026-12-23: „Keine Mitteilungen bei offenem Chat, egal
  // ob mit dieser Person oder nicht“; gleiche Regel wie quietInOpenApp in src/data/pushTarget.ts). Termine und alles
  // andere kommen weiter. Mehrere Nachrichten derselben Person ersetzen einander, statt sich zu stapeln.
  //
  // Jeder Push muss trotzdem eine Mitteilung zeigen (Prüfung 2026-12-28): Das Abo verspricht `userVisibleOnly`, und
  // Safari (Mac, iPhone) löscht es nach drei Pushes ohne Mitteilung; danach kommt auf diesem Gerät gar nichts mehr,
  // bis die Person Push neu einschaltet. Bei offenem Chat zeigt der Service Worker die Nachricht darum still und
  // schließt sie sofort wieder. Ein Fehler beim Prüfen der Fenster zeigt sie lieber normal, als sie zu verschlucken.
  const options = {
    body: data.body || '',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: chat ? 'chat-' + chat[1].toLowerCase() : data.tag,
    renotify: !!chat,
    data: { url },
    actions: actionsFor(data, url),
  };
  const title = data.title || 'KiezCoins';
  const shown = self.clients
    .matchAll({ type: 'window' })
    .then((list) =>
      list.some((c) => c.visibilityState === 'visible' && /^(?:\/network)?\/chat(?:[/?#]|$)/i.test(new URL(c.url).pathname)),
    )
    .catch(() => false)
    .then((chatOpen) => {
      if (!(chat && chatOpen)) return self.registration.showNotification(title, options);
      // Eigene Kennung, damit eine noch stehende Mitteilung aus diesem Chat nicht mit verschwindet
      const quiet = 'still-' + Date.now();
      return self.registration
        .showNotification(title, { ...options, tag: quiet, renotify: false, silent: true })
        .then(() => self.registration.getNotifications({ tag: quiet }))
        .then((list) => list.forEach((n) => n.close()));
    });
  // Erinnerungen und Termine miauen (Maria, 2026-12-21). Eigene Töne kann eine Mitteilung im Browser nicht spielen,
  // darum spielt ein offenes Fenster der App den Laut (onReminderPush in src/data/pushNative.ts). Ein Fehler hier
  // darf den Push nicht scheitern lassen (Safari zählt einen abgelehnten Push wie einen ohne Mitteilung).
  const meow =
    typeof data.tag === 'string' && data.tag.indexOf('reminders-') === 0
      ? self.clients
          .matchAll({ type: 'window' })
          .then((list) => {
            for (const client of list) client.postMessage({ type: 'reminder' });
          })
          .catch(() => undefined)
      : Promise.resolve();
  event.waitUntil(Promise.all([shown, meow]));
});

// Tippen öffnet die passende Seite: in einem offenen Fenster der App, sonst in einem neuen
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = (event.notification.data && event.notification.data.url) || '/';
  const place = event.action === 'karte' ? placeOf(path) : null;
  if (place) {
    event.waitUntil(self.clients.openWindow('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(place)));
    return;
  }
  // Die Function push nennt Pfade der Netzwerk-App ohne /network (/chat/…, /routine?…). Die App liegt seit 29.12.2026
  // unter /network (web-app/vercel.json); direkt dorthin statt über die Weiterleitung, damit das offene Fenster bleibt.
  const inApp = /^\/(?!network(?:[/?#]|$)|calendar(?:[/?#]|$)|kalender(?:[/?#]|$))/.test(path) ? '/network' + path : path;
  const url = new URL(inApp, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          return client.focus().then((c) => (c && 'navigate' in c ? c.navigate(url) : c));
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});

// Service Worker der Web-App (Daria, 2026-11-16): nur für Push-Nachrichten. Er speichert nichts zwischen,
// die App lädt immer frisch vom Server. Die Edge Function `push` schickt { title, body, url, tag }.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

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
  const shown = self.clients.matchAll({ type: 'window' }).then((list) => {
    const chatOpen = list.some(
      (c) => c.visibilityState === 'visible' && /^\/chat(?:[/?#]|$)/i.test(new URL(c.url).pathname),
    );
    if (chat && chatOpen) return undefined;
    return self.registration.showNotification(data.title || 'KiezCoins', {
      body: data.body || '',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: chat ? 'chat-' + chat[1].toLowerCase() : data.tag,
      renotify: !!chat,
      data: { url },
    });
  });
  // Erinnerungen und Termine miauen (Maria, 2026-12-21). Eigene Töne kann eine Mitteilung im Browser nicht spielen,
  // darum spielt ein offenes Fenster der App den Laut (onReminderPush in src/data/pushNative.ts).
  const meow =
    typeof data.tag === 'string' && data.tag.indexOf('reminders-') === 0
      ? self.clients.matchAll({ type: 'window' }).then((list) => {
          for (const client of list) client.postMessage({ type: 'reminder' });
        })
      : Promise.resolve();
  event.waitUntil(Promise.all([shown, meow]));
});

// Tippen öffnet die passende Seite: in einem offenen Fenster der App, sonst in einem neuen
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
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

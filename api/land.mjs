// Land der Anfrage für kiezcoins.de (Daria, 09.12.2026): Die Webseite zeigt den Hinweis auf KiezCoins im App Store
// nur in Ländern, in denen die App dort steht (config.appStoreLaender, scripts/build-download-site.mjs).
// Vercel setzt das Land aus der IP in den Kopf x-vercel-ip-country. Gespeichert wird nichts.

export function GET(request) {
  const land = (request.headers.get('x-vercel-ip-country') ?? '').toUpperCase().slice(0, 2);
  return new Response(JSON.stringify({ land }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store' },
  });
}

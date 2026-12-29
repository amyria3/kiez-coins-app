// Ergänzt app.json. Im Browser liegt der Kalender unter app.kiezcoins.de/calendar/ (Maria Arkadieff, 2026-12-29:
// „calender with c no?“), den Pfad setzt scripts/build-web-app.mjs über EXPO_WEB_BASE_URL, nur für den Web-Build.
// app.json behält "/kalender": Ein geänderter Wert dort ändert den Fingerabdruck, und die Builds in TestFlight
// bekämen keine Updates mehr. In der App auf dem Handy spielt baseUrl keine Rolle.
module.exports = ({ config }) => {
  const baseUrl = process.env.EXPO_WEB_BASE_URL;
  return baseUrl ? { ...config, experiments: { ...config.experiments, baseUrl } } : config;
};

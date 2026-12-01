/**
 * Route `s/[slug]/[person]`: Digitale Visitenkarte einer Person im Team (Daria, 2026-12-01, Migration
 * 20261201000800). kiezcoins.de/s/<kurzname>/<person>?k=<schlüssel> leitet hierher (api/s.mjs). Dieselbe Seite wie
 * `s/[slug]/visitenkarte`; der Schlüssel entscheidet, ob die Person darauf steht.
 */
export { default } from './visitenkarte';

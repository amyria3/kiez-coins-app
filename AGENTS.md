This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
node scripts/test.mjs       # tests for pure app logic (tests/*.test.ts)
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint, typecheck and tests before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- No feature is off by default (Daria, 2026-11-08). New features, modes and settings start switched on for everyone, and stay on after an update. A feature is off only when Daria or the person themselves switched it off on purpose. A gate that hides a finished feature needs Daria's explicit decision, noted with date next to the switch.
- Feature-Freischaltung (Daria, 2026-11-10): every feature outside the core gets a key in `src/data/unlock.ts` and a row in `public.features`, and the app asks `useFeature('key')`. Never gate a feature with a direct `isModerator()` check. Details: Documentation, `kiez-coins/DATENBANK.md`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
- Private chats (`public.messages`): never read them with a direct query. If Daria asks you to look into a chat, use `select * from public.chat_einsehen('<id a>', '<id b>', 'Claude', '<reason>');` so the read is logged in `chat_access_log`. Counting or checking structure without `body` is fine (Daria, 2026-10-27).

- Names in code (Daria, 2026-11-15): identifiers are English. Domain terms stay German as proper names: Kater, Kiez, Edenstein, Schaufenster, Coins, Krabbe, Routine (e.g. `KaterBubble`, `useKiezName`). Routes, URL parameters (`?reiter=`, `?modus=`), stored keys and data values stay as they are. Comments and docs are German.
- Shared packages (Maria, 2026-12-28): code used by more than one app (KiezCoins, Kalender, later Digital Detox) lives in npm workspaces under `packages/`, `@kiezcoins/ui` (theme, icons and components in `components/`, desktop columns and layout helpers in `lib/`) and `@kiezcoins/sprache` (`t()`, languages, translations in `i18n/`). Move an existing component into the package, never rebuild it for a new app (e.g. `Segments` with its animation). Keep the folder layout of `src/` when moving, so relative imports stay. A package never imports from an app (`src/…`), and neither `ui` nor `sprache` touches the database: changed texts come in via `setTextOverrides`, data via props. ESLint enforces both. Text scripts (`scripts/text-keys.mjs`, `app-texts.mjs`, `konto-suche.mjs`) read `packages/` too. Docs: Documentation, `kiez-coins/app/Anleitung_App.md`, section „Aufbau“.
- Colors and spacing come from `packages/ui/theme/tokens.ts` (`color.*` roles, `space[…]`). Fixed values in components only for content palettes: badges, showcase designs, other platforms' brand colors, QR code, business card, color wheel. Odd pixel offsets (e.g. -3, 13) may stay as numbers.
- Look switches without a restart (Daria, 2026-11-30): `color`, `text`, `font` and the other look-dependent tokens are refilled in place when the look changes. Read them while rendering, never copy them into a module-level constant (`const INK = color.x` keeps the old look). Module-level stylesheets go in `themed(() => StyleSheet.create({ … }))`, other derived objects in `themed(() => ({ … }))`. Look flags come from `appLook` (`appLook.isMono`). Every route in `src/app` calls `useLook()`, as do `memo` components. `tests/refill.test.ts` checks routes and stylesheets.
- Comments describe the current state with date and reason. History („vorher #…“) belongs in the docs (Designsystem, ENTSCHEIDUNGEN), not in code.
- Fingerprint (expo-updates `runtimeVersion: fingerprint`): native packages, `app.json`, the app icons **and the `scripts` in `package.json`** are part of it. Changing any of them means existing APKs get no more updates until a new APK is built. Do not touch them outside a planned native build; check with `npx expo-updates fingerprint:generate --platform android` (2026-11-15: a new npm script had changed it).
- Large files: split by topic into a folder and keep the old file as a re-export, so imports stay the same (e.g. `src/data/remote/`, `src/data/store/`, `src/components/routine/`). Non-route code never goes into `src/app/`.
- Tests: pure logic without React Native lives in its own modules (`src/data/reminderDates.ts`, `src/data/urgency.ts`, `src/data/richText.ts`, `src/lib/mentions.ts`) and is tested in `tests/*.test.ts` with Node's test runner (`node scripts/test.mjs`). No Jest, no new dependency.

## Committing

- Claude may commit and push directly to `main` (Daria, 2026-10-23).
- Do not implement a feature that was only discussed and is not yet on `main` without Daria's explicit request (2026-10-23).

## Releases

- Web, iPhone and Android always run the same state (Daria, 2026-10-25). Every change on `main` must reach all platforms.
- Vercel rebuilds the web app on every push to `main`. iPhone testers use the web app until TestFlight exists.
- Android: the GitHub Actions workflow `.github/workflows/android.yml` runs on every push to `main` (moved from EAS Workflows on 2026-11-07, because the free 60 Expo CI minutes ran out within days). It needs the GitHub secrets `EXPO_TOKEN` and `SUPABASE_SECRET_KEY`. Same native fingerprint as an existing APK → it publishes an `expo-updates` update to channel `preview`. Changed fingerprint (native packages, `app.json`, icons, plugins) → it builds a new APK, uploads it to the Supabase bucket `downloads` and sets `download_settings.latest_version_code`. The app then shows `UpdateHint` with a download button.
- Every pull request runs `.github/workflows/pruefen.yml` (2026-12-28): fingerprint against the store version (`scripts/store-fingerabdruck.json`), types, lint, tests, the website build and the web-app build including `apps/kalender`. Do not merge while it is red. A red fingerprint means updates would no longer reach the store builds: merge only if a new store build is planned. After each store release, enter the new fingerprints in `scripts/store-fingerabdruck.json`.
- After every merge to `main`, check that the Android workflow run for it went green. If it failed or did not start, tell Daria right away in plain words: that Android is now behind, why, and what she needs to do (Daria, 2026-11-07).
- After a push with native changes, tell Daria that a new APK is being built and that testers will see the update hint.
- Raise `download_settings.min_version_code` only when older APKs no longer work with the database or the code; tell Daria first.

## UI work

Follow `kiez-coins/design/UX_UI_Regeln.md`, `kiez-coins/design/Icon_Regelwerk.md` and `kiez-coins/design/Designsystem.md` in Documentation. Every icon has exactly one meaning per look, and every meaning has exactly one icon. Before drawing or changing an icon, read `kiez-coins/design/Icons_zeichnen.md` ("So entsteht ein neues Icon") and use the tools in `scripts/icons-kiez/` to measure and to build the sheet; the Klartext line is derived from the Kiez shape, never drawn separately.

- Questions, answers and explanations always use their component (Daria, 2026-11-18): a question with its answer is a `QuestionHint` or `Explanation` from `src/components/Content.tsx`, a status or hint is a `Notice`. Never plain grey `Text` for them.

## Documentation

- All docs (concept, decisions, app status, structure, database) live only in the private repo [amyria3/Documentation](https://github.com/amyria3/Documentation). Do not add docs to this repo.
- The to-do list is `kiez-coins/app/TODO.md` in Documentation. Unclear points, aborted processes and open tasks go into `kiez-coins/offen/` there (`YYYY-MM-DD_offen_topic.md`), with everything another account needs to take over. Rules in `kiez-coins/offen/README.md`. The folder `Übergabe/` in this repo is gone (Daria, 2026-11-16).
- Daria's source files (badges, cat) live in `design/`.
- Exception: `design/funktionsstand/FUNKTIONSSTAND.md` („Was die App heute kann“) is generated from the code by `scripts/funktionsstand.mjs` and kept current by the workflow „Funktionsstand“ (Daria, 2026-12-08). Before telling anyone what the app can or cannot do (also outside the project), read it there, not from screenshots or memory. Never edit it by hand; to add a fact, extend the script.
- Whenever Daria has to run SQL (a migration, a check query, a script), give her the GitHub link to the file or the full SQL text in the chat, every time (Daria, 2026-10-31).
- When you add a migration or a database function in `supabase/migrations`, update the database doc in Documentation. Its daily check fails otherwise.

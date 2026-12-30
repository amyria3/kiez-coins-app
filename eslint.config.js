// ESLint für Expo (https://docs.expo.dev/guides/using-eslint). Aufruf: npx expo lint
// eslint-config-expo 58 läuft mit ESLint 9; mit ESLint 10 bricht eslint-plugin-react ab (Stand 31.10.2026).
const { defineConfig, globalIgnores } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  globalIgnores(['dist/*', 'website/*', 'public/*', 'apps/kalender/public/*', 'scripts/site/*', 'supabase/functions/*', 'design/*']),
  expoConfig,
  {
    // Diese Regeln gelten für den React Compiler, den die App nicht nutzt. Sie melden vor allem
    // `useRef(new Animated.Value(…)).current`, das in React Native üblich ist.
    rules: {
      'react-hooks/refs': 'off',
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/purity': 'off',
    },
  },
  {
    // whisper.rn nennt in `exports` nur Unterpfade (`./*`), keinen Wurzeleintrag; Metro und TypeScript finden
    // `whisper.rn/index`, der Resolver von eslint-plugin-import nicht (Kalender, Sprechen, 2026-12-29)
    files: ['apps/kalender/lib/speech.ts'],
    rules: { 'import/no-unresolved': ['error', { ignore: ['^whisper\\.rn/'] }], 'import/namespace': 'off' },
  },
  {
    // Typografie gebunden (Daria, 2026-11-13): Schriftgröße, Zeilenhöhe und Schrift kommen aus den Rollen in `text`
    // (packages/ui/theme/tokens.ts). Erlaubt bleibt die Hervorhebung über `font.*`, etwa fett im Fließtext.
    files: ['src/**/*.{ts,tsx}', 'packages/**/*.{ts,tsx}'],
    ignores: ['packages/ui/theme/tokens.ts'],
    rules: {
      'no-restricted-syntax': [
        'warn',
        {
          selector: "Property[key.name=/^(fontSize|lineHeight)$/][value.type='Literal']",
          message: 'Schriftgröße und Zeilenhöhe über eine Rolle aus `text` setzen (packages/ui/theme/tokens.ts).',
        },
        {
          selector: "Property[key.name='fontFamily'][value.type='Literal']",
          message: 'Schrift über `text.*` oder `font.*` setzen, nicht als Name.',
        },
      ],
    },
  },
  {
    // Looks über Tokens (Daria, 2026-11-30: „Kiez und Mono teilen sich Layout und Spacing, Abweichungen erfolgen über das
    // Theme“): Komponenten lesen Werte aus packages/ui/theme/tokens.ts und fragen nie nach dem Look. Die Liste unten sind die
    // Dateien, die das noch tun; sie wird mit jedem Umbauschritt kürzer und kommt nie dazu.
    files: ['src/**/*.{ts,tsx}', 'packages/**/*.{ts,tsx}'],
    ignores: [
      'packages/ui/theme/**',
      'src/app/me.tsx',
      'packages/posts/components/Badges.tsx',
      'packages/posts/components/BeforeAfterPost.tsx',
      'packages/posts/components/ChallengePost.tsx',
      'src/components/ChatThreadView.tsx',
      'src/components/KaterStage.tsx',
      'src/components/ProgressCard.tsx',
      'src/components/Screen.tsx',
      'src/components/ShareDialog.tsx',
      'src/components/ShipWaves.tsx',
      'packages/posts/components/ShowcasePlaceholder.tsx',
      'src/components/ShowcaseSearch.tsx',
      'packages/posts/components/WithMentions.tsx',
      'packages/posts/components/feed/GalleryFrame.tsx',
      'packages/ui/components/handShape.ts',
      'packages/ui/components/handSwitch.ts',
      'src/components/icons/Brand.tsx',
      'packages/ui/components/icons/Icon.tsx',
      'src/components/icons/katerAvatarSvg.ts',
      'src/components/routine/calendar.tsx',
      'src/components/routine/cards.tsx',
      'src/components/routine/monthWide.tsx',
      'src/components/routine/shared.tsx',
      'src/components/routine/stack.tsx',
      'src/components/routine/styles.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/theme/look'],
              importNames: ['isMono', 'isKlartext', 'isLight', 'handDrawn'],
              message: 'Nicht nach dem Look fragen: Wert als Token in packages/ui/theme/tokens.ts anlegen (z. B. `navBar`, `page`).',
            },
          ],
        },
      ],
    },
  },
  {
    // Gemeinsame Pakete (Maria, 28.12.2026): Ein Paket importiert nie aus einer App, `ui` und `sprache` nie aus der
    // Datenbank. Sonst hängt die Gestaltung wieder an KiezCoins, und die Kalender-App kann sie nicht nutzen.
    files: ['packages/ui/**/*.{ts,tsx,mjs}', 'packages/sprache/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['**/src/**'], message: 'Pakete importieren nichts aus einer App.' },
            { group: ['@supabase/*', '@kiezcoins/daten', '@kiezcoins/daten/*'], message: '`ui` und `sprache` kennen die Datenbank nicht: Daten von außen übergeben.' },
          ],
        },
      ],
    },
  },
{
    // Paket `daten` (Maria, 28.12.2026): darf die Datenbank, aber nie etwas aus einer App.
    files: ['packages/daten/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ group: ['**/src/**'], message: 'Pakete importieren nichts aus einer App.' }] }],
    },
  },
]);

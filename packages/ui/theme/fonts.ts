import { Platform } from 'react-native';
import { useFonts } from 'expo-font';
import { Asset } from 'expo-asset';
import { Inter_300Light } from '@expo-google-fonts/inter/300Light';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Karla_300Light } from '@expo-google-fonts/karla/300Light';
import { Karla_400Regular } from '@expo-google-fonts/karla/400Regular';
import { Karla_500Medium } from '@expo-google-fonts/karla/500Medium';
import { Karla_600SemiBold } from '@expo-google-fonts/karla/600SemiBold';
import { Karla_300Light_Italic } from '@expo-google-fonts/karla/300Light_Italic';
import { Karla_400Regular_Italic } from '@expo-google-fonts/karla/400Regular_Italic';
import { InterTight_600SemiBold } from '@expo-google-fonts/inter-tight/600SemiBold';
import { Unbounded_300Light } from '@expo-google-fonts/unbounded/300Light';
import { Unbounded_500Medium } from '@expo-google-fonts/unbounded/500Medium';
import { SpaceGrotesk_300Light } from '@expo-google-fonts/space-grotesk/300Light';
import { SpaceGrotesk_400Regular } from '@expo-google-fonts/space-grotesk/400Regular';
import { SpaceGrotesk_500Medium } from '@expo-google-fonts/space-grotesk/500Medium';
import { SpaceGrotesk_600SemiBold } from '@expo-google-fonts/space-grotesk/600SemiBold';
import { SpaceMono_400Regular } from '@expo-google-fonts/space-mono/400Regular';
import { SpaceMono_700Bold } from '@expo-google-fonts/space-mono/700Bold';

/**
 * Schriften im Web (Daria, 2026-11-23: Die Digitale Visitenkarte soll nach dem Scannen schnell erscheinen).
 * Die App meldet jede Schrift nur per @font-face an, mit `font-display: swap`. Der Browser lädt dann nur die
 * Schriften, die auf der Seite wirklich vorkommen, und erst, wenn er sie braucht. Bis dahin steht der Text in der
 * Systemschrift. useFonts aus expo-font lädt dagegen alle elf Dateien (rund 3,7 MB) vorab, die dann mit der Seite
 * um die Leitung konkurrieren.
 */
let registered = false;
export function registerWebFonts(fonts: Record<string, number>): void {
  if (registered || typeof document === 'undefined') return;
  registered = true;
  const css = Object.entries(fonts)
    .map(([family, mod]) => `@font-face{font-family:${JSON.stringify(family)};src:url(${JSON.stringify(Asset.fromModule(mod).uri)});font-display:swap}`)
    .join('\n');
  const style = document.createElement('style');
  style.id = 'kiez-fonts';
  style.textContent = css;
  document.head.appendChild(style);
}

/** Schriften aller KiezCoins-Apps (Kalender und KiezCoins gleich) */
export const FONT_FILES = {
  Inter_300Light,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Karla_300Light,
  Karla_400Regular,
  Karla_500Medium,
  Karla_600SemiBold,
  // Echte Kursivschnitte für Namen in festen Sätzen (`nameFont` in tokens.ts)
  Karla_300Light_Italic,
  Karla_400Regular_Italic,
  InterTight_600SemiBold,
  Unbounded_300Light,
  Unbounded_500Medium,
  // Klartext (2026-11-29)
  SpaceGrotesk_300Light,
  SpaceGrotesk_400Regular,
  SpaceGrotesk_500Medium,
  SpaceGrotesk_600SemiBold,
  SpaceMono_400Regular,
  SpaceMono_700Bold,
};
// Im Web meldet diese Datei die Schriften nur an; der Browser lädt, was die Seite braucht, und der Start
// wartet nicht darauf (Daria, 2026-11-23). Auf dem Handy lädt useFonts alle Schriften vor dem Start.
export const useAppFonts: () => [boolean, Error | null] =
  Platform.OS === 'web'
    ? () => {
        registerWebFonts(FONT_FILES);
        return [true, null];
      }
    : () => useFonts(FONT_FILES);

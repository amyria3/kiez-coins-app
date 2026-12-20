import { Stack } from 'expo-router';

import { color, groundStyle } from '../../theme/tokens';
import { useLook } from '../../theme/look';

/** Flow „Onboarding“: Anmelden, „Was möchtest Du tun?“ mit Zustimmung, „Wohin zuerst?“ (Maria Arkadieff, 2026-12-20). Kiez bleibt als Seite für die App (`?from=app`). */
export default function OnboardingLayout() {
  useLook();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg.screen, ...groundStyle } }} />;
}

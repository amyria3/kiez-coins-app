import { View } from 'react-native';

import { Notice, SectionLabel } from '@kiezcoins/ui/components/Content';
import { RadioOption } from '@kiezcoins/ui/components/Form';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { t } from '@kiezcoins/sprache/texts';
import { useLook, appLook, looks, setLook, setShade, shades, type Look, type Shade } from '@kiezcoins/ui/theme/look';
import { space } from '@kiezcoins/ui/theme/tokens';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';

/**
 * Route `account/look` (Dein Konto › Look, Daria, 2026-11-25): Kiez oder Mono, Light-Modus vorerst ausgeblendet. Ein Wechsel
 * greift sofort, ohne Neustart (2026-11-30, theme/look.ts). Im Web wählt der Link `?look=mono` (oder `kiez`) vor.
 * Für Kiez darunter hell, dunkel oder wie das Gerät (Dark Mode, Daria, 2026-11-30), im Web auch per `?erscheinung=`.
 */
export default function LookScreen() {
  useLook();
  const goBack = useGoBack();
  const choose = (next: Look) => {
    if (next !== appLook.look) setLook(next);
  };
  const chooseShade = (next: Shade) => {
    if (next !== appLook.shade) setShade(next);
  };

  return (
    <SubScreen title="Look" navigation="back" onLeadingPress={goBack}>
      <Notice message="Wie soll KiezCoins für Dich aussehen?" />
      <View style={{ gap: space[8] }}>
        {/* Kiez zuletzt, damit „Hell oder dunkel“ direkt darunter steht und nicht durch „Mono“ abgetrennt ist
            (Daria, 2026-12-02) */}
        {[...looks.filter((l) => l.code !== 'kiez'), ...looks.filter((l) => l.code === 'kiez')].map((l) => (
          <RadioOption
            key={l.code}
            label={t('{name} – {description}', { name: t(l.name), description: t(l.description) })}
            selected={appLook.look === l.code}
            onPress={() => choose(l.code)}
          />
        ))}
      </View>
      {appLook.look === 'kiez' ? (
        <>
          <SectionLabel>{t('Hell oder dunkel')}</SectionLabel>
          <View style={{ gap: space[8] }}>
            {shades.map((s) => (
              <RadioOption key={s.code} label={t(s.name)} selected={appLook.shade === s.code} onPress={() => chooseShade(s.code)} />
            ))}
          </View>
        </>
      ) : null}
    </SubScreen>
  );
}

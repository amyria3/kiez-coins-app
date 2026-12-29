import { View } from 'react-native';

import { SectionLabel } from '@kiezcoins/ui/components/Content';
import { RadioOption } from '@kiezcoins/ui/components/Form';
import { t } from '@kiezcoins/sprache/texts';
import { useLook, appLook, looks, setLook, setShade, shades, type Look, type Shade } from '@kiezcoins/ui/theme/look';
import { space } from '@kiezcoins/ui/theme/tokens';

/**
 * Auswahl des Looks (Dein Konto › Look, Daria, 2026-11-25): Kiez oder Mono, für Kiez darunter hell, dunkel oder wie das
 * Gerät. Ein Wechsel greift sofort. Aus der Seite `account/look` in KiezCoins hierher gezogen, damit der Kalender
 * dieselbe Auswahl zeigt (Maria, 2026-12-29: „Andere Looks fehlen?“). Der Look gilt für beide Apps auf diesem Gerät.
 */
export function LookChoice() {
  useLook();
  const choose = (next: Look) => {
    if (next !== appLook.look) setLook(next);
  };
  const chooseShade = (next: Shade) => {
    if (next !== appLook.shade) setShade(next);
  };
  return (
    <>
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
    </>
  );
}

import { useState } from 'react';
import { View } from 'react-native';

import { Notice, SectionLabel } from '../../components/Content';
import { RadioOption } from '../../components/Form';
import { SubScreen } from '../../components/Screen';
import { t } from '../../data/texts';
import { look, looks, setLook, setShade, shade, shades, type Look, type Shade } from '../../theme/look';
import { space } from '../../theme/tokens';
import { useGoBack } from '../../lib/goBack';

/**
 * Route `account/look` (Dein Konto › Look, Daria, 2026-11-25): Kiez oder Mono, Light-Modus vorerst ausgeblendet. Ein Wechsel startet die
 * App neu, da die Farben beim Start feststehen. Im Web wählt der Link `?look=mono` (oder `kiez`) vor.
 * Für Kiez darunter hell, dunkel oder wie das Gerät (Dark Mode, Daria, 2026-11-30), im Web auch per `?erscheinung=`.
 */
export default function LookScreen() {
  const goBack = useGoBack();
  const [choice, setChoice] = useState<Look>(look);
  const [shadeChoice, setShadeChoice] = useState<Shade>(shade);

  const choose = (next: Look) => {
    setChoice(next);
    if (next !== look) void setLook(next);
  };
  const chooseShade = (next: Shade) => {
    setShadeChoice(next);
    if (next !== shade) void setShade(next);
  };

  return (
    <SubScreen title="Look" navigation="back" onLeadingPress={goBack}>
      <Notice message="Wie soll KiezCoins für Dich aussehen? Nach dem Wechsel startet die App neu." />
      <View style={{ gap: space[8] }}>
        {looks.map((l) => (
          <RadioOption
            key={l.code}
            label={t('{name} – {description}', { name: t(l.name), description: t(l.description) })}
            selected={choice === l.code}
            onPress={() => choose(l.code)}
          />
        ))}
      </View>
      {look === 'kiez' ? (
        <>
          <SectionLabel>{t('Hell oder dunkel')}</SectionLabel>
          <View style={{ gap: space[8] }}>
            {shades.map((s) => (
              <RadioOption key={s.code} label={t(s.name)} selected={shadeChoice === s.code} onPress={() => chooseShade(s.code)} />
            ))}
          </View>
        </>
      ) : null}
    </SubScreen>
  );
}

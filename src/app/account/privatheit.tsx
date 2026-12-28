import { FieldGroup, QuestionHint, SettingsSections } from '@kiezcoins/ui/components/Content';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { PRIVACY_FAQ } from '../../data/privacy';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Route `account/privatheit` (Dein Konto › Wer sieht was?, Daria, 03.12.2026: „Wir brauchen ein FAQ“). Fragen und
 * Antworten aus data/privacy.ts, als `QuestionHint` wie jede Frage mit Antwort in der App. Abschnitte im Rahmen der
 * Einstellungsseiten (SettingsSections).
 */
export default function PrivacyFaq() {
  useLook();
  const goBack = useGoBack();
  return (
    <SubScreen title="Wer sieht was?" navigation="back" onLeadingPress={goBack}>
      <SettingsSections>
        {PRIVACY_FAQ.map((section) => (
          <FieldGroup key={section.heading} heading label={section.heading}>
            {section.items.map((item) => (
              <QuestionHint key={item.question} question={item.question} answer={item.answer} />
            ))}
          </FieldGroup>
        ))}
      </SettingsSections>
    </SubScreen>
  );
}

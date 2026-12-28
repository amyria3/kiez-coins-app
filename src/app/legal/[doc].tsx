import { StyleSheet, View } from 'react-native';
import { Text } from '@kiezcoins/ui/components/T';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { NavRow } from '@kiezcoins/ui/components/Rows';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { getLanguage, useTexts } from '@kiezcoins/sprache/texts';
import { QuestionHint } from '@kiezcoins/ui/components/Content';
import { LEGAL_STAND, legalDocIds, legalDocs, type LegalDocId } from '../../data/legal';
import { themed, color, space, text } from '@kiezcoins/ui/theme/tokens';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Route `legal/[doc]` mit `impressum`, `datenschutz` oder `bedingungen`.
 * Erreichbar ohne Anmeldung (Start, Kodex) und aus „Dein Konto“. Texte in `data/legal.ts`,
 * Daria ändert sie über das Texte-CMS (Tabelle `app_texts`, Ort „Rechtstexte“).
 */
export default function LegalScreen() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const id: LegalDocId = legalDocIds.includes(doc as LegalDocId) ? (doc as LegalDocId) : 'impressum';
  const current = legalDocs[id];
  const tx = useTexts();

  return (
    <SubScreen title={tx(current.title)} subtitle={tx(`Stand ${LEGAL_STAND}`)} navigation="back" onLeadingPress={goBack}>
      {getLanguage() !== 'de' ? <QuestionHint question="Welche Fassung gilt?" answer="Die deutsche Fassung ist verbindlich. Die Übersetzung dient zur Orientierung." /> : null}
      {current.intro ? <Text style={styles.intro}>{tx(current.intro)}</Text> : null}
      {current.sections.map((section, index) => (
        <View key={index} style={styles.section}>
          {section.heading ? (
            <Text style={styles.heading} accessibilityRole="header">
              {tx(section.heading)}
            </Text>
          ) : null}
          {section.paragraphs.map((paragraph, p) => (
            <Text key={p} style={styles.paragraph} selectable>
              {tx(paragraph)}
            </Text>
          ))}
        </View>
      ))}
      <View style={styles.more}>
        {legalDocIds
          .filter((other) => other !== id)
          .map((other) => (
            <NavRow key={other} label={tx(legalDocs[other].title)} onPress={() => router.replace(`/legal/${other}`)} />
          ))}
      </View>
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  intro: { ...text.body, color: color.text.primary },
  section: { gap: space[8] },
  heading: { ...text.title, color: color.text.primary },
  paragraph: { ...text.body, color: color.text.secondary },
  more: { gap: space[8], paddingTop: space[16] },
}));

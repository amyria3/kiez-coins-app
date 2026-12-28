import { GenderChoice } from '../../components/GenderChoice';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useStore } from '../../data/store';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Route `account/gender` (Dein Konto › Persönliche Angaben › Grammatisches Geschlecht, Daria 24.10.2026, seit 27.10.2026 nur dort).
 * Die Wahl gilt sofort für Texte an Dich und, sobald gespeichert, für Texte anderer über Dich.
 */
export default function Gender() {
  useLook();
  const goBack = useGoBack();
  const { profile, dispatch } = useStore();
  return (
    <SubScreen title="Grammatisches Geschlecht" navigation="back" onLeadingPress={goBack}>
      <GenderChoice value={profile.gender ?? 'person'} onChange={(gender) => dispatch({ type: 'updateProfile', patch: { gender } })} />
    </SubScreen>
  );
}

import { useState } from 'react';
import { Keyboard } from 'react-native';
import { useGlobalSearchParams, useRouter } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { FieldGroup, QuestionHint } from '@kiezcoins/ui/components/Content';
import { Chip, ChipGroup } from '@kiezcoins/ui/components/Form';
import { t } from '@kiezcoins/sprache/texts';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { CurrentPlaceField } from '../../../components/CurrentPlaceField';
import { useDraft, useSaveDraft } from './_layout';
import { useNudge } from '@kiezcoins/ui/components/Nudge';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { customAmountError, RewardField, rewardOf, type RewardValue } from '../../../components/compose/RewardField';
import { bountyFits, bountyPresets, clampBounty } from '../../../data/coins';
import { DEFAULT_PARTICIPATION, ParticipantsField } from '../../../components/compose/ParticipantsField';
import type { Participation } from '../../../data/remote';
import { useLook } from '@kiezcoins/ui/theme/look';
import { feedHref } from '../../../lib/feedLink';

const durations = [
  { days: 1, label: '1 Tag' },
  { days: 3, label: '3 Tage' },
  { days: 7, label: '1 Woche' },
  { days: 30, label: '1 Monat' },
];

/**
 * Route `challenge/create/step-2`. Figma: `challenge/create/step-2`.
 * Belohnung optional: Edensteine oder Coins („Das ist mir bares Geld wert“), nie beides. Weiter zur Vorschau.
 */
export default function CreateStep2() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { from } = useGlobalSearchParams<{ from?: string }>();
  const locationField = useNudge();
  const amountField = useNudge();

  const [draft, setDraft] = useDraft();
  const { save, busy: saving } = useSaveDraft();
  // Eigener Betrag als Text; undefined = einer der Vorschläge
  const [customText, setCustomText] = useState<string | undefined>(
    draft.bountyAmount !== undefined && !bountyPresets((draft.participation ?? DEFAULT_PARTICIPATION).max).includes(draft.bountyAmount)
      ? String(draft.bountyAmount)
      : undefined,
  );
  const [reward, setReward] = useState<RewardValue>({
    reward: rewardOf(draft.edensteine, draft.bountyAmount),
    edensteine: draft.edensteine,
    bountyAmount: draft.bountyAmount,
  });
  const changeReward = (next: RewardValue) => {
    setReward(next);
    setDraft((d) => ({ ...d, bountyAmount: next.reward === 'euro' ? next.bountyAmount : undefined, edensteine: next.reward === 'eden' ? next.edensteine : undefined }));
  };

  // Mehrere Personen: auch mit Coins, dann höchstens 10 und pro Platz 5 bis 50 € (Daria, 28.10.2026)
  const participation = draft.participation ?? DEFAULT_PARTICIPATION;
  const coins = reward.reward === 'euro';
  const changeParticipation = (next: Participation) => {
    setDraft((d) => ({ ...d, participation: next }));
    // Betrag in den neuen Bereich holen, eigener Betrag wird zum Vorschlag
    if (coins && reward.bountyAmount !== undefined && !bountyFits(reward.bountyAmount, next.max)) {
      setCustomText(undefined);
      changeReward({ ...reward, bountyAmount: clampBounty(reward.bountyAmount, next.max) });
    }
  };
  const places = participation.max;

  const customError = customText !== undefined ? customAmountError(customText, places) : undefined;
  const amountProblem = () => customError ?? customAmountError('0', places) ?? t('Wähle einen Betrag.');
  // Nur ein Bild: keine Coins
  const isChallenge = draft.type !== 'photo';
  const bountyAmount = isChallenge && coins ? reward.bountyAmount : undefined;
  const edensteine = isChallenge && reward.reward === 'eden' ? reward.edensteine : undefined;
  const amountOk = !isChallenge || !coins || (bountyAmount !== undefined && bountyFits(bountyAmount, places) && !customError);
  const canPublish = draft.location.trim().length > 0 && amountOk;

  // Veröffentlicht wird erst in der Vorschau.
  const preview = () => {
    if (!canPublish || (!draft.photo && !draft.pages?.length)) return;
    setDraft((d) => ({ ...d, bountyAmount, edensteine }));
    // Tastatur zu, bevor die Vorschau aufgeht: Sie braucht den ganzen Bildschirm (Daria, 2026-11-18)
    Keyboard.dismiss();
    router.push('/challenge/create/preview');
  };

  return (
    <SubScreen
      title={isChallenge ? 'Challenge erstellen' : draft.pages?.length ? 'Text posten' : 'Bild posten'}
      subtitle="Schritt 2 von 2"
      navigation="back"
      // Aus dem Blatt über dem Feed: zurück ins Blatt, das noch offen ist
      onLeadingPress={() => (from === 'feed' ? router.dismissTo(feedHref()) : goBack())}
      actions={
        <>
          <Button label="Vorschau" onPress={preview} disabled={!canPublish || saving}
            whyDisabled={() =>
              saving ? undefined : !draft.location.trim() ? locationField.nudge('Wo soll es stattfinden?') : amountField.nudge(amountProblem())
            }
          />
          <Button busy={saving}
            label={saving ? 'Wird gespeichert …' : 'Als Entwurf speichern'}
            variant="ghost"
            onPress={save}
            disabled={saving}
          />
        </>
      }
    >
      <CurrentPlaceField
        variant="button"
        label="Ort"
        required
        nudge={locationField}
        helperText="Vorschlag auf Grundlage Deines Standorts, ohne Hausnummer."
        value={draft.location}
        onChangeText={(location) => setDraft((d) => ({ ...d, location }))}
        onPlace={(location, coords) => setDraft((d) => ({ ...d, location, coords }))}
        notFound="Gib Deine PLZ von Hand ein oder erlaube den Standort in den Einstellungen."
      />
      {/* Der Reiter bestimmt das Publikum, der 5-km-Schalter ist weg (Daria, 01.12.2026). Hier steht nur, wer den Post sieht */}
      {draft.private ? null : (
        <QuestionHint
          question="Wer sieht diesen Post?"
          answer={
            draft.localOnly
              ? 'Alle im Umkreis von 5 km um den Ort des Posts. In „Überall“ steht er nicht. Das kannst Du später im Menü des Posts ändern.'
              : 'Alle, die KiezCoins nutzen, in „Überall“ und in ihrem Kiez. Das kannst Du später im Menü des Posts ändern.'
          }
        />
      )}
      {isChallenge ? (
      <>
      <ParticipantsField value={participation} onChange={changeParticipation} coins={coins} />
      <RewardField
        value={reward}
        onChange={changeReward}
        places={places}
        seed="neue-we-challenge"
        customText={customText}
        onCustomTextChange={setCustomText}
        amountNudge={amountField}
      />
      </>
      ) : null}
      {/* Ein Bild hat keinen Zeitraum, es ist keine Challenge (Daria, 30.10.2026) */}
      {isChallenge ? (
        <FieldGroup label="Zeitraum">
          <ChipGroup>
            {durations.map(({ days, label }) => (
              <Chip
                key={days}
                label={label}
                selected={draft.durationDays === days}
                onPress={() => setDraft((d) => ({ ...d, durationDays: days }))}
              />
            ))}
          </ChipGroup>
        </FieldGroup>
      ) : null}
    </SubScreen>
  );
}


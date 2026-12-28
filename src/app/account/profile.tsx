import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@kiezcoins/ui/components/T';
import { useRouter } from 'expo-router';

import { Avatar } from '../../components/AuthorRow';
import { AvatarCropper } from '../../components/AvatarCropper';
import { Section } from '@kiezcoins/ui/components/Section';
import { BadgeSettings } from '../../components/BadgeSettings';
import { choosePhoto } from '../../components/PhotoFields';
import { DropRing, useImageDrop } from '../../components/ImageDrop';
import { GearsLoader, SMALL_GEARS } from '@kiezcoins/ui/components/GearsLoader';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { FieldGroup, SettingsSections } from '@kiezcoins/ui/components/Content';
import { EditableRow, NavRow } from '@kiezcoins/ui/components/Rows';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useAuth } from '../../data/auth';
import { genderLabel } from '../../data/format';
import { errorText, loadProfileExtras, normalizeWebsite, saveAvatar, saveHandle, saveProfileExtras, type ProfileExtras } from '../../data/remote';
import { useCurrentUser, useStore } from '../../data/store';
import type { ImageSource } from '../../data/types';
import { themed, color, radius, space, text } from '@kiezcoins/ui/theme/tokens';
import { t } from '@kiezcoins/sprache/texts';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';
import { useHandleSuggestions } from '../../data/handleSuggestions';
import { isStrangerHandle } from '../../data/strangerHandle';

const AVATAR = 112;

/** Route `account/profile` (Push aus der Profilkarte in „Dein Konto“): persönliche Angaben ändern. */
export default function PersonalDetails() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { profile, mode, dispatch } = useStore();
  const me = useCurrentUser();
  const { session } = useAuth();
  const live = mode === 'live' && !!session;
  const handleSuggestions = useHandleSuggestions(live);
  const [uploading, setUploading] = useState(false);
  // Bio und Webseite: null, solange sie laden oder bei einem Fehler (dann ausgeblendet)
  const [extras, setExtras] = useState<ProfileExtras | null>(live ? null : { bio: '', website: '' });
  useEffect(() => {
    if (!live) return;
    loadProfileExtras(session.user.id).then(setExtras);
  }, [live, session]);
  // Gibt zurück, ob gespeichert ist: Dann zeigt die Zeile „Gespeichert ✓“ (Live speichern, 2026-12-21)
  const saveExtra = async (patch: Partial<ProfileExtras>) => {
    if (!extras) return false;
    const next = { ...extras, ...patch, ...(patch.website !== undefined ? { website: normalizeWebsite(patch.website) } : {}) };
    if (next.website && !/^https?:\/\/[^\s]+\.[^\s]+$/i.test(next.website)) {
      Alert.alert('Webseite nicht gespeichert', 'Gib eine Webadresse ein, zum Beispiel kiezcoins.de.');
      return false;
    }
    setExtras(next);
    if (!live) return true;
    try {
      await saveProfileExtras(session.user.id, patch);
      return true;
    } catch (error) {
      setExtras(extras);
      Alert.alert('Nicht gespeichert', errorText(error));
      return false;
    }
  };

  // Profilbild: hochladen, alten Pfad ersetzen, dann sofort überall zeigen
  const setAvatar = async (photo: ImageSource | null) => {
    if (!live) {
      dispatch({ type: 'setAvatar', avatar: photo ?? undefined });
      return;
    }
    setUploading(true);
    try {
      const avatar = await saveAvatar(session.user.id, photo);
      dispatch({ type: 'setAvatar', avatar });
    } catch (error) {
      Alert.alert('Profilbild nicht gespeichert', errorText(error));
    } finally {
      setUploading(false);
    }
  };
  // Nach der Wahl den Ausschnitt im Kreis festlegen (Daria, 29.10.2026). Auch das jetzige Bild lässt sich neu zuschneiden.
  const [cropUri, setCropUri] = useState<string>();
  const uriOf = (photo?: ImageSource) =>
    typeof photo === 'object' && photo && 'uri' in photo && typeof photo.uri === 'string' ? photo.uri : undefined;
  const pickAvatar = () =>
    choosePhoto((photo) => setCropUri(uriOf(photo)), {
      title: me.avatar ? 'Profilbild ändern' : 'Profilbild hinzufügen',
      onRemove: me.avatar ? () => setAvatar(null) : undefined,
      extra: uriOf(me.avatar) ? { text: 'Ausschnitt ändern', onPress: () => setCropUri(uriOf(me.avatar)) } : undefined,
    });

  // Browser: Ein Bild aufs Profilbild ziehen geht wie „Foto auswählen“ in den Kreis zum Zuschneiden (ImageDrop.tsx)
  const drop = useImageDrop(uploading ? undefined : (dropped) => setCropUri(uriOf(dropped[0])));

  const saveHandleName = async (handle: string) => {
    if (live) {
      const failure = await saveHandle(session.user.id, handle);
      if (failure) {
        Alert.alert('Deckname nicht geändert', failure);
        return false;
      }
    }
    dispatch({ type: 'updateProfile', patch: { handle: handle.trim() } });
    return true;
  };


  return (
    <SubScreen title="Persönliche Angaben" navigation="back" onLeadingPress={goBack}>
      <Pressable
        ref={drop.dropRef}
        onPress={pickAvatar}
        disabled={uploading}
        accessibilityRole="button"
        accessibilityLabel={me.avatar ? t('Profilbild ändern') : t('Profilbild hinzufügen')}
        style={({ pressed }) => [styles.avatarBlock, pressed && styles.pressed]}
      >
        <View>
          {/* Abzeichen rechts und größer; es zeigt, ob eins am Avatar eingeblendet ist (Daria, 2026-11-01) */}
          <Avatar user={{ ...me, name: profile.handle || me.name }} diameter={AVATAR} badgeSize={44} />
          {uploading ? (
            <View style={styles.uploading}>
              <GearsLoader size={40} only={SMALL_GEARS} />
            </View>
          ) : null}
          {drop.dragging ? <DropRing radius={AVATAR / 2} /> : null}
        </View>
        {/* Kamera und Text als dezente Pille unter dem Bild (Daria, 2026-11-01) */}
        <View style={styles.avatarPill}>
          <Icon name="camera" size={16} color={color.text.primary} />
          <Text style={styles.avatarLabel}>{me.avatar ? 'Profilbild ändern' : 'Profilbild hinzufügen'}</Text>
        </View>
      </Pressable>
      {/* Abschnitte wie auf „Funktionen“ (SettingsSections, Daria, 2026-12-02) */}
      <SettingsSections>
      <FieldGroup heading label="Profil">
        <EditableRow
          label="Deckname (Nickname)"
          value={profile.handle || me.name}
          maxLength={30}
          onSave={saveHandleName}
          suggestions={handleSuggestions}
          startEmpty={isStrangerHandle(profile.handle || me.name)}
        />
        {/* Ansprache ausgeblendet (Daria, 29.10.2026). Gespeicherte Werte bleiben und gelten weiter, sonst „Pirat:in“. */}
        <NavRow
          label="Grammatisches Geschlecht"
          value={genderLabel(profile.gender)}
          onPress={() => router.push('/account/gender')}
        />
        <NavRow
          label="Kiez"
          value={profile.kiez ?? 'Noch nicht festgelegt'}
          onPress={() => router.push({ pathname: '/onboarding/kiez', params: { from: 'app' } })}
        />
      </FieldGroup>
      {extras ? (
        <FieldGroup heading label="Über Dich">
          <EditableRow
            label="Kurze Bio"
            value={extras.bio}
            placeholder={t('Ein, zwei Sätze über Dich')}
            maxLength={160}
            multiline
            allowEmpty
            onSave={(bio) => saveExtra({ bio })}
          />
          <EditableRow
            label="Webseite"
            value={extras.website.replace(/^https?:\/\//i, '')}
            placeholder={t('z. B. deine-seite.de')}
            maxLength={200}
            keyboardType="url"
            allowEmpty
            onSave={(website) => saveExtra({ website })}
          />
        </FieldGroup>
      ) : null}
      {/* Abzeichen (Daria, 2026-11-01) */}
      <Section id="abzeichen">
        <BadgeSettings />
      </Section>
      {profile.email ? (
        <FieldGroup heading label="Anmeldung">
          <Text style={styles.secondary}>{profile.email}</Text>
        </FieldGroup>
      ) : null}
      </SettingsSections>
      <AvatarCropper
        uri={cropUri}
        onCancel={() => setCropUri(undefined)}
        onDone={(uri) => {
          setCropUri(undefined);
          setAvatar({ uri });
        }}
      />
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  secondary: { ...text.body, color: color.text.secondary },
  avatarBlock: { alignItems: 'center', gap: space[16], paddingVertical: space[8] },
  pressed: { opacity: 0.8 },
  uploading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: radius.full,
    backgroundColor: color.overlay.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[8],
    minHeight: 36,
    paddingHorizontal: space[16],
    borderRadius: radius.full,
    backgroundColor: color.bg.surface,
  },
  avatarLabel: { ...text.body, color: color.text.primary },
}));

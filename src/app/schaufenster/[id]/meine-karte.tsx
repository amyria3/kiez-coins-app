import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { AvatarCropper } from '../../../components/AvatarCropper';
import { Button } from '../../../components/Button';
import { FieldGroup, Notice, SettingsSections } from '../../../components/Content';
import { choosePhoto, EMAIL_FIELD, NAME_FIELD, PHONE_FIELD, SwitchRow, TextField } from '../../../components/Form';
import { SubScreen } from '../../../components/Screen';
import { PageTabBar } from '../../../components/TabBar';
import { EditButton } from '../../../components/ShowcaseManage';
import { BusinessCard } from '../../../components/showcase/BusinessCard';
import { CardFanBar, useCardFan } from '../../../components/showcase/CardActions';
import { useDesktop } from '../../../theme/layout';
import { ImageSlot } from '../../../components/showcase/ImageSlot';
import { Text } from '../../../components/T';
import { PHONE_PATTERN } from '../../../data/digitalCard.mjs';
import { hasDigitalCard, loadShowcase, type Showcase, type TeamCardPerson } from '../../../data/showcase';
import { useStore } from '../../../data/store';
import { isPersonSlug, PERSON_LINKS_MAX, suggestPersonSlug } from '../../../data/teamCard.mjs';
import { deleteTeamCard, loadOwnTeamCard, saveTeamCard, setTeamCardFromShowcase, withPerson } from '../../../data/teamCards';
import { t } from '../../../data/texts';
import type { ImageSource } from '../../../data/types';
import { useGoBack } from '../../../lib/goBack';
import { useLook } from '../../../theme/look';
import { themed, color, space, text } from '../../../theme/tokens';
import { useShowcaseRouteId, withShowcaseRoute } from '../../../components/showcase/ShowcaseRoute';

const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
const uriOf = (photo?: ImageSource | null) =>
  typeof photo === 'object' && photo && 'uri' in photo && typeof photo.uri === 'string' ? photo.uri : undefined;

type Form = { name: string; role: string; slug: string; email: string; phone: string };

/**
 * Route `schaufenster/[id]/meine-karte`: die eigene Digitale Visitenkarte einer Person im Team (Daria, 2026-12-01,
 * Migration 20261201000800). Ohne Karte zeigt sie das Formular, danach die Karte mit denselben Knöpfen wie die Karte des
 * Schaufensters (BusinessCard). Name, Rolle, Foto, Mail, Telefon und bis zu 5 eigene Links kommen von der Person,
 * alles andere vom Schaufenster. Die Adresse ist kiezcoins.de/s/<kurzname>/<person> mit eigenem Schlüssel.
 */
export default withShowcaseRoute(OwnBusinessCard);

function OwnBusinessCard() {
  useLook();
  // Id auch unter `/schaufenster/<kurzname>` (components/showcase/ShowcaseRoute.tsx)
  const id = useShowcaseRouteId();
  const goBack = useGoBack();
  const { currentUserId } = useStore();
  const [showcase, setShowcase] = useState<Showcase | null | undefined>(undefined);
  const [team, setTeam] = useState(false);
  // undefined: lädt; 'missing': Die Datenbank kennt die Karten noch nicht (Migration 20261201000800 fehlt)
  const [card, setCard] = useState<TeamCardPerson | null | 'missing' | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  // Fächer am Handy wie auf der Karte des Schaufensters (Daria, 01.12.2026)
  const fan = useCardFan();
  const { desktop } = useDesktop();

  const reload = useCallback(() => {
    loadShowcase(id, currentUserId).then(
      (d) => {
        setShowcase(d?.showcase ?? null);
        setTeam(!!d?.access.team);
      },
      () => setShowcase(null),
    );
    loadOwnTeamCard(id, currentUserId).then(
      (c) => setCard(c === undefined ? 'missing' : c),
      () => setCard('missing'),
    );
  }, [id, currentUserId]);
  useFocusEffect(reload);

  const frame = (children: React.ReactNode, actions?: React.ReactNode, trailing?: React.ReactNode, above?: React.ReactNode) => (
    <SubScreen title={t('Deine Visitenkarte')} navigation="back" onLeadingPress={editing ? () => setEditing(false) : goBack} actions={actions} trailing={trailing}
      // Untere Leiste bleibt, außer im Formular mit „Speichern“ unten (Daria, 01.12.2026)
      tabBar={actions ? undefined : <>{above}<PageTabBar here={id ? { kind: 'person', id } : undefined} /></>}>
      {children}
    </SubScreen>
  );

  if (showcase === undefined || card === undefined) return frame(<ActivityIndicator color={color.text.secondary} />);
  if (!showcase || !team) {
    return frame(<Notice message={t('Eine eigene Visitenkarte haben nur Menschen im Team dieses Schaufensters.')} />);
  }
  if (card === 'missing') {
    return frame(<Notice message={t('Eigene Visitenkarten gibt es hier noch nicht, unserer Datenbank fehlt dafür ein Schritt. Das liegt bei uns, nicht an Dir.')} />);
  }
  const shareable = hasDigitalCard(showcase);

  if (card && !editing) {
    return frame(
      <View style={styles.page}>
        {!shareable ? (
          <Notice message={t('Deine Karte ist angelegt. Weitergeben kannst Du sie, sobald das Schaufenster öffentlich und online ist.')} />
        ) : null}
        {!card.enabled ? (
          <Notice variant="warning" message={t('Die Gründer:in hat Deine Karte ausgeschaltet. Wer ihren Link öffnet, sieht die Karte des Schaufensters.')} />
        ) : null}
        <BusinessCard
          showcase={withPerson(showcase, card)}
          viewer="team"
          origin="manage"
          fan={desktop || !shareable ? undefined : fan}
          // Ansicht der Karte: nur Karte und Weitergeben (Daria, 01.12.2026). Bearbeiten ist der Stift rechts oben,
          // Löschen steht am Ende des Formulars.
          teamNote={null}
        />
      </View>,
      undefined,
      <EditButton ink={color.text.primary} label={t('Visitenkarte bearbeiten')} onPress={() => setEditing(true)} />,
      desktop || !shareable ? null : <CardFanBar showcase={withPerson(showcase, card)} viewer="team" origin="manage" fan={fan} />,
    );
  }

  return (
    <CardForm
      showcase={showcase}
      card={card ?? null}
      userId={currentUserId}
      frame={frame}
      onSaved={(saved) => {
        setCard(saved);
        setEditing(false);
      }}
      onDeleted={() => {
        setCard(null);
        setEditing(false);
      }}
    />
  );
}

function CardForm({
  showcase,
  card,
  userId,
  frame,
  onSaved,
  onDeleted,
}: {
  showcase: Showcase;
  card: TeamCardPerson | null;
  userId: string;
  frame: (children: React.ReactNode, actions?: React.ReactNode, trailing?: React.ReactNode) => React.ReactElement;
  onSaved: (card: TeamCardPerson) => void;
  onDeleted: () => void;
}) {
  const router = useRouter();
  /**
   * Angaben aus dem Schaufenster übernehmen (Daria, 02.12.2026: „Beides“, sofort und als Schalter der Entkopplung).
   * An: Name, Mail, Telefon, Links und Logo kommen aus dem Schaufenster und bleiben abgeglichen, ändern lassen sie sich
   * nur dort. Aus: Die Daten bleiben stehen und lassen sich frei ändern. Rolle und Kurzname gehören immer der Person.
   */
  const [sync, setSync] = useState(card?.fromShowcase ?? false);
  const [form, setForm] = useState<Form>({
    name: card?.name ?? '',
    role: card?.role ?? '',
    slug: card?.slug ?? '',
    email: card?.email ?? '',
    phone: card?.phone ?? '',
  });
  // Kurzname folgt dem Vornamen, bis die Person ihn selbst ändert
  const [slugTouched, setSlugTouched] = useState(!!card);
  const [links, setLinks] = useState<string[]>(card?.links.length ? card.links : ['']);
  // `null`: entfernt; undefined: nie gesetzt
  const [photo, setPhoto] = useState<ImageSource | null | undefined>(card?.photo);
  const [photoCrop, setPhotoCrop] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const set = (key: keyof Form) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value, ...(key === 'name' && !slugTouched ? { slug: suggestPersonSlug(value) } : {}) }));
  const slug = form.slug.trim().toLowerCase();
  const nameOk = sync || !!form.name.trim();
  const slugOk = isPersonSlug(slug);
  const emailOk = sync || !form.email.trim() || isEmail(form.email);
  const phoneOk = sync || !form.phone.trim() || PHONE_PATTERN.test(form.phone.trim());
  const linkOk = (l: string) => !l.trim() || /^https:\/\/\S+$/i.test(l.trim());
  const linksOk = sync || links.every(linkOk);

  const switchSync = (on: boolean) => {
    setSync(on);
    if (on) {
      if (!slugTouched && !form.slug) setForm((f) => ({ ...f, slug: suggestPersonSlug(showcase.name) }));
      return;
    }
    // Aus: Was die Karte eben noch zeigte, bleibt als eigene Angabe stehen (wie in der Datenbank)
    setForm((f) => ({
      ...f,
      name: f.name.trim() ? f.name : showcase.name.slice(0, 60),
      email: f.email.trim() ? f.email : (showcase.email ?? ''),
      phone: f.phone.trim() ? f.phone : (showcase.phone ?? ''),
    }));
  };

  const pickPhoto = () =>
    choosePhoto((p) => setPhotoCrop(uriOf(p)), {
      title: photo ? t('Foto ändern') : t('Foto hinzufügen'),
      onRemove: photo ? () => setPhoto(null) : undefined,
      extra: uriOf(photo) ? { text: t('Ausschnitt ändern'), onPress: () => setPhotoCrop(uriOf(photo)) } : undefined,
    });

  const save = async () => {
    setBusy(true);
    setFailed(null);
    try {
      // Beim Ausschalten zuerst der Schalter, sonst überschriebe der Abgleich die eben eingetragenen Angaben
      if (card?.fromShowcase && !sync) await setTeamCardFromShowcase(showcase.id, false);
      let saved = await saveTeamCard(showcase.id, userId, {
        slug,
        name: sync ? showcase.name.slice(0, 60) : form.name,
        role: form.role,
        photo: sync ? undefined : (photo ?? undefined),
        photoPath: sync || photo === null ? undefined : card?.photoPath,
        email: sync ? '' : form.email,
        phone: sync ? '' : form.phone,
        links: sync ? [] : links.map((l) => l.trim()).filter(Boolean),
      });
      if (sync && !saved.fromShowcase) saved = await setTeamCardFromShowcase(showcase.id, true);
      onSaved(saved);
    } catch (error) {
      setFailed((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const fromShowcase = (what: string) => t('Leer lassen: Auf der Karte steht {what} von {name}.', { what: t(what), name: showcase.name });

  return frame(
    <View style={styles.form}>
      <AvatarCropper
        uri={photoCrop}
        onCancel={() => setPhotoCrop(undefined)}
        onDone={(uri) => {
          setPhotoCrop(undefined);
          setPhoto({ uri });
        }}
      />
      <Text style={styles.body}>
        {t('Deine Karte zeigt Dich mit {name} als Rahmen. Adresse, Öffnungszeiten, Services und Logo kommen vom Schaufenster.', { name: showcase.name })}
      </Text>
      {/* Abschnitte wie auf „Funktionen“ und „Inhalte bearbeiten“ (SettingsSections, Daria, 2026-12-02) */}
      <SettingsSections>
      <FieldGroup heading label={t('Aus dem Schaufenster')}>
        <SwitchRow
          label={t('Angaben übernehmen')}
          description={
            sync
              ? t('Name, Mail, Telefon, Links und Logo kommen aus „{name}“ und bleiben gleich. Ändern kannst Du sie dort.', { name: showcase.name })
              : t('Aus: Du trägst Deine Angaben selbst ein.')
          }
          value={sync}
          onValueChange={switchSync}
        >
          <View style={styles.fields}>
            <Text style={styles.body}>{[
                showcase.name,
                showcase.email,
                showcase.phone,
                showcase.links.length === 1 ? t('1 Link') : showcase.links.length ? t('{n} Links', { n: showcase.links.length }) : '',
              ]
                .filter(Boolean)
                .join('\n')}</Text>
            <Button
              label={t('Im Schaufenster ändern')}
              variant="secondary"
              onPress={() => router.push({ pathname: '/schaufenster/[id]/bearbeiten', params: { id: showcase.id } })}
            />
          </View>
        </SwitchRow>
      </FieldGroup>
      <FieldGroup heading label={t('Du')}>
        <View style={styles.fields}>
          {sync ? null : (
            <>
          <ImageSlot label={t('Foto')} round image={photo ?? undefined} onPress={pickPhoto} onDrop={(p) => setPhotoCrop(uriOf(p))} />
          <Text style={styles.meta}>{t('Ohne Foto steht das Logo des Schaufensters auf der Karte.')}</Text>
          <TextField
            label={t('Name')}
            required
            value={form.name}
            onChangeText={set('name')}
            maxLength={60}
            placeholder="Mia Muster"
            helperText={t('Steht so auf der Karte. Dein Deckname in KiezCoins bleibt davon getrennt.')}
            {...NAME_FIELD}
          />
            </>
          )}
          <TextField label={t('Rolle')} value={form.role} onChangeText={set('role')} maxLength={60} placeholder={t('Inhaberin, Barista, Vorstand …')} />
        </View>
      </FieldGroup>
      {sync ? null : (
      <FieldGroup heading label={t('Kontakt')}>
        <View style={styles.fields}>
          <TextField
            label={t('E-Mail')}
            value={form.email}
            onChangeText={set('email')}
            maxLength={254}
            placeholder="mia@kiezblick.de"
            {...EMAIL_FIELD}
            helperText={fromShowcase('die Mail')}
            error={emailOk ? undefined : t('Bitte eine E-Mail-Adresse wie mia@kiezblick.de eintragen')}
          />
          <TextField
            label={t('Telefon')}
            value={form.phone}
            onChangeText={set('phone')}
            maxLength={30}
            placeholder="0341 123456"
            {...PHONE_FIELD}
            helperText={fromShowcase('die Nummer')}
            error={phoneOk ? undefined : t('Bitte nur Ziffern, Leerzeichen und + ( ) / - eintragen')}
          />
          <View style={styles.links}>
            {links.map((l, i) => (
              <TextField
                key={i}
                label={links.length > 1 ? t('Eigener Link {n}', { n: i + 1 }) : t('Eigener Link')}
                value={l}
                onChangeText={(v) => setLinks((all) => all.map((x, k) => (k === i ? v : x)))}
                maxLength={300}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                placeholder="https://linkedin.com/in/mia"
                helperText={i === 0 ? t('Steht vor den Links des Schaufensters.') : undefined}
                error={linkOk(l) ? undefined : t('Der Link beginnt mit https://')}
              />
            ))}
            {links.length < PERSON_LINKS_MAX ? (
              <Button label={t('Weiteren Link hinzufügen')} icon="plus" variant="ghost" onPress={() => setLinks((all) => [...all, ''])} />
            ) : null}
          </View>
        </View>
      </FieldGroup>
      )}
      <FieldGroup heading label={t('Adresse der Karte')}>
        <TextField
          label={t('Kurzname')}
          required
          value={form.slug}
          onChangeText={(v) => {
            setSlugTouched(true);
            setForm((f) => ({ ...f, slug: v.toLowerCase() }));
          }}
          maxLength={20}
          autoCapitalize="none"
          autoCorrect={false}
          helperText={t('kiezcoins.de/s/{showcase}/{person}. Die Karte öffnet nur über Deinen Link oder QR-Code.', { showcase: showcase.slug, person: slug || '…' })}
          error={!form.slug || slugOk ? undefined : t('2 bis 20 Zeichen: Kleinbuchstaben, Ziffern und Bindestrich')}
        />
      </FieldGroup>
      </SettingsSections>
      {failed ? <Notice variant="warning" message={failed} onClose={() => setFailed(null)} /> : null}
      {card ? <DeleteCard showcaseId={showcase.id} onDeleted={onDeleted} /> : null}
    </View>,
    <Button label={card ? t('Speichern') : t('Karte anlegen')} busy={busy} disabled={!nameOk || !slugOk || !emailOk || !phoneOk || !linksOk} onPress={save} />,
  );
}

function DeleteCard({ showcaseId, onDeleted }: { showcaseId: string; onDeleted: () => void }) {
  const [failed, setFailed] = useState<string | null>(null);
  const remove = async () => {
    try {
      await deleteTeamCard(showcaseId);
      onDeleted();
    } catch (error) {
      setFailed((error as Error).message);
    }
  };
  const ask = () =>
    Alert.alert(t('Karte löschen?'), t('Deine Angaben verschwinden. Wer Deinen alten Link oder QR-Code öffnet, sieht danach die Karte des Schaufensters.'), [
      { text: t('Abbrechen'), style: 'cancel' },
      { text: t('Karte löschen'), style: 'destructive', onPress: remove },
    ]);
  return (
    <>
      <Button label={t('Karte löschen')} variant="danger" onPress={ask} />
      {failed ? <Notice variant="warning" message={failed} onClose={() => setFailed(null)} /> : null}
    </>
  );
}

const styles = themed(() => StyleSheet.create({
  page: { gap: space[24] },
  form: { gap: space[24] },
  fields: { gap: space[16] },
  links: { gap: space[8] },
  body: { ...text.body, color: color.text.primary },
  meta: { ...text.caption, color: color.text.secondary },
}));

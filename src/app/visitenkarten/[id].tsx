import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { AvatarCropper } from '../../components/AvatarCropper';
import { Button } from '@kiezcoins/ui/components/Button';
import { FieldGroup, Notice, SettingsSections } from '@kiezcoins/ui/components/Content';
import { Dropdown } from '@kiezcoins/ui/components/Dropdown';
import { EMAIL_FIELD, ghostUnderPill, NAME_FIELD, PHONE_FIELD, SIDE_PILL_TOP, SwitchRow, TextField } from '@kiezcoins/ui/components/Form';
import { choosePhoto } from '../../components/PhotoFields';
import { FeedSign } from '../../components/GroupCard';
import { BadgeButton } from '@kiezcoins/ui/components/ListToggle';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { PageTabBar } from '../../components/TabBar';
import { EditButton } from '../../components/ShowcaseManage';
import { BusinessCard } from '../../components/showcase/BusinessCard';
import { CardFanBar, useCardFan } from '../../components/showcase/CardActions';
import { ImageSlot } from '../../components/showcase/ImageSlot';
import { SeenBecause } from '../../components/showcase/SeenBecause';
import { LiveSave, SaveMark, useSaveMarks } from '@kiezcoins/ui/components/SaveMark';
import { Text } from '@kiezcoins/ui/components/T';
import { PHONE_PATTERN } from '../../data/digitalCard.mjs';
import { cardVisibility, loadShowcase, setShowcaseCardOnly, useMyShowcases, type CardOnlyField, type Showcase, type TeamCardPerson } from '../../data/showcase';
import { useStore } from '../../data/store';
import { PERSON_LINKS_MAX } from '../../data/teamCard.mjs';
import { askPublish, PrivacyOption, publishWarning, type PrivacySwitch } from '../../components/PrivacyOption';
import { COUPLED_CARD, COUPLED_CARD_EXCEPT, COUPLED_CARD_FOLLOWERS, COUPLED_CARD_MANY, FOLLOWERS_OF, newlyPublic, REACH, SHOW_SWITCH_NAMED } from '../../data/privacy';
import { deleteCard, loadMyCard, loadMyCards, personShell, savePersonCard, setCardFromShowcase, setPersonCardHidden, withPerson } from '../../data/teamCards';
import { t } from '@kiezcoins/sprache/texts';
import type { ImageSource } from '../../data/types';
import { feedHref } from '../../lib/feedLink';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useDesktop } from '@kiezcoins/ui/theme/layout';
import { useLook } from '@kiezcoins/ui/theme/look';
import { themed, color, space, text } from '@kiezcoins/ui/theme/tokens';
import { useSettingsWidth } from '@kiezcoins/ui/components/desktopColumns';

const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
const uriOf = (photo?: ImageSource | null) =>
  typeof photo === 'object' && photo && 'uri' in photo && typeof photo.uri === 'string' ? photo.uri : undefined;
/** Schlüssel der Auswahl „Bezug“ für „Ohne Bezug“ */
const NONE = '';

type Form = { name: string; role: string; email: string; phone: string };
type Frame = (children: React.ReactNode, actions?: React.ReactNode, trailing?: React.ReactNode, above?: React.ReactNode) => React.ReactElement;

/**
 * Route `visitenkarten/[id]`: eine eigene Digitale Visitenkarte, `visitenkarten/neu` legt eine an (Daria, 02.12.2026,
 * Regel-Doc V1 bis V8, Migration 20261202000300). Die Karte gehört der Person: ohne Bezug oder zu einer Gruppe, in der
 * sie Mitglied ist. Hat die Gruppe ein Schaufenster, gibt es der Karte den Rahmen, und nur dann gibt es „Angaben aus
 * ‹Schaufenster› übernehmen“. Pflicht ist nur der Name. Die Adresse ist kiezcoins.de/k/<schlüssel>.
 * `?bearbeiten=1` öffnet gleich das Formular. `?gruppe=<id>` wählt beim Anlegen den Bezug vor (aus Schaufenster und Gruppe, `schaufenster/[id]/meine-karte`).
 * Ansicht und Formular kommen aus der früheren `schaufenster/[id]/meine-karte`, Aufbau und Abstände unverändert.
 */
export default function OwnCardPage() {
  useLook();
  const { id, gruppe, bearbeiten } = useLocalSearchParams<{ id: string; gruppe?: string; bearbeiten?: string }>();
  const creating = id === 'neu';
  const router = useRouter();
  const goBack = useGoBack();
  const { currentUserId, groups } = useStore();
  // Nach dem Speichern neu laden: Die Karte kann die Schalter eines Schaufensters mitspeichern (gekoppelte Angabe)
  const [savedCount, setSavedCount] = useState(0);
  const showcases = useMyShowcases(savedCount);
  // undefined: lädt; 'missing': Die Datenbank kennt Karten ohne Schaufenster noch nicht (Migration 20261202000300)
  const [card, setCard] = useState<TeamCardPerson | null | 'missing' | undefined>(creating ? null : undefined);
  // Beim Anlegen: alle eigenen Karten, damit nur freie Bezüge zur Wahl stehen (V3)
  const [mine, setMine] = useState<TeamCardPerson[] | 'missing' | undefined>(undefined);
  const [bezug, setBezug] = useState<string | undefined>(creating ? gruppe : undefined);
  // `?bearbeiten=1`: gleich das Formular (aus „Visitenkarte verwalten“ in der Liste)
  const [editing, setEditing] = useState(creating || bearbeiten === '1');
  // Beim Bearbeiten eine Einstellungsseite (420), die Karte selbst behält ihre Breite
  useSettingsWidth(editing);
  const fan = useCardFan();
  const { desktop } = useDesktop();

  const reload = useCallback(() => {
    if (creating) {
      loadMyCards(currentUserId).then((all) => setMine(all ?? 'missing'), () => setMine('missing'));
      return;
    }
    loadMyCard(id, currentUserId).then(
      (c) => setCard(c === undefined ? 'missing' : c),
      () => setCard('missing'),
    );
  }, [creating, id, currentUserId]);
  useFocusEffect(reload);

  // Freie Bezüge (V3): ohne Bezug, wenn es noch keine solche Karte gibt, dazu jede Gruppe ohne eigene Karte
  const free = useMemo(() => {
    if (!Array.isArray(mine)) return null;
    const taken = new Set(mine.map((c) => c.groupId ?? NONE));
    // K5 (Daria, 02.12.2026): nur Gruppen mit „Etwas exklusiver“. Familie, WG und so weiter bleiben konspirativ und
    // stehen hier nie. Ebenso nie mit
    // konspirativem Schaufenster: Dort gibt es keine Digitale Visitenkarte (Maria, 09.12.2026)
    const secret = new Set((showcases ?? []).filter((s) => s.visibility === 'hidden').map((s) => s.groupId));
    return [...(taken.has(NONE) ? [] : [NONE]), ...groups.filter((g) => !taken.has(g.id) && g.visibility !== 'hidden' && !secret.has(g.id)).map((g) => g.id)];
  }, [mine, groups, showcases]);
  useEffect(() => {
    // Vorgewählt: die Gruppe aus der Adresse, sonst der erste freie Bezug
    if (!free || (bezug !== undefined && free.includes(bezug))) return;
    setBezug(free[0]);
  }, [free, bezug]);

  // Rahmen der Karte: das Schaufenster der Gruppe, vollständig geladen (Mail und Telefon für „Angaben übernehmen“)
  const groupId = card && card !== 'missing' ? card.groupId : bezug || undefined;
  const showcaseId = card && card !== 'missing' ? card.showcaseId : showcases?.find((s) => s.groupId === groupId)?.id;
  const [showcase, setShowcase] = useState<Showcase | null | undefined>(undefined);
  useEffect(() => {
    if (!showcaseId) return setShowcase(null);
    setShowcase(undefined);
    let live = true;
    loadShowcase(showcaseId, currentUserId).then((d) => live && setShowcase(d?.showcase ?? null), () => live && setShowcase(null));
    return () => {
      live = false;
    };
  }, [showcaseId, currentUserId]);
  const group = groupId ? groups.find((g) => g.id === groupId) : undefined;

  const frame: Frame = (children, actions, trailing, above) => (
    <SubScreen
      title={t('Deine Visitenkarte')}
      navigation="back"
      onLeadingPress={editing && !creating ? () => setEditing(false) : goBack}
      actions={actions}
      trailing={trailing}
      // Untere Leiste bleibt, außer im Formular mit „Speichern“ unten (Daria, 01.12.2026)
      tabBar={actions ? undefined : <>{above}<PageTabBar here={showcaseId ? { kind: 'person', id: showcaseId } : undefined} /></>}
    >
      {children}
    </SubScreen>
  );

  if (card === undefined || (creating && mine === undefined) || (showcaseId && showcase === undefined)) {
    return frame(<ActivityIndicator color={color.text.secondary} />);
  }
  if (card === 'missing' || mine === 'missing') {
    return frame(<Notice message={t('Visitenkarten ohne Schaufenster gibt es hier noch nicht, unserer Datenbank fehlt dafür ein Schritt. Das liegt bei uns, nicht an Dir.')} />);
  }
  if (!creating && !card) {
    return frame(<Notice message={t('Diese Karte gibt es nicht mehr.')} />);
  }
  if (creating && free && !free.length) {
    return frame(<Notice message={t('Du hast schon eine Karte ohne Bezug und eine zu jeder Deiner Gruppen. Du kannst sie unter „Deine Visitenkarten“ ändern.')} />);
  }
  const frameShowcase = showcase ?? null;
  // Weitergeben lässt sich eine Karte mit Schaufenster nur, solange es „Demokratisch“ oder „Etwas exklusiver“ und online
  // ist (public_team_card)
  const shareable = !frameShowcase || (cardVisibility(frameShowcase.visibility) && frameShowcase.switches.online);

  if (card && !editing) {
    const shown = frameShowcase ? withPerson(frameShowcase, card) : personShell(card);
    // Wege zu Gruppe und Schaufenster der Karte (Daria, 02.12.2026: aus jedem Ding zurück zu dem, womit es verknüpft ist)
    const ways =
      group || frameShowcase ? (
        <View style={styles.ways}>
          {frameShowcase ? (
            <BadgeButton small label="Dein {name} Schaufenster" name={frameShowcase.name} icon="village" onPress={() => router.push({ pathname: '/schaufenster/[id]', params: { id: frameShowcase.id } })} />
          ) : null}
          {group ? (
            <BadgeButton small label="Deine {name} Gruppe" name={group.name} glyph={<FeedSign iconSize={12} />} onPress={() => router.dismissTo(feedHref({ gruppe: group.id }))} />
          ) : null}
        </View>
      ) : null;
    return frame(
      <View style={styles.page}>
        {!shareable ? (
          <Notice message={t('Deine Karte ist angelegt. Du kannst sie weitergeben, sobald das Schaufenster öffentlich und online ist.')} />
        ) : null}
        {/* Gruppe konspirativ: Die Datenbank gibt die Karte dann gar nicht heraus, auch nicht an Dich (Maria, 09.12.2026) */}
        {!card.enabled ? (
          <Notice variant="warning" message={t('Die Gründer:in hat Deine Karte ausgeschaltet. Wer ihren Link öffnet, sieht Deine Angaben nicht.')} />
        ) : null}
        <BusinessCard
          showcase={shown}
          viewer="team"
          origin="manage"
          fan={desktop || !shareable ? undefined : fan}
          // Ansicht der Karte: nur Karte und Weitergeben (Daria, 01.12.2026). Bearbeiten ist der Stift rechts oben,
          // Löschen steht am Ende des Formulars.
          teamNote={null}
          // Warum hier ausgeblendete Angaben stehen (Daria, 03.12.2026)
          notice={<SeenBecause showcase={shown} role="owner" />}
          after={ways}
        />
      </View>,
      undefined,
      <EditButton ink={color.text.primary} label={t('Visitenkarte bearbeiten')} onPress={() => setEditing(true)} />,
      desktop || !shareable ? null : <CardFanBar showcase={shown} viewer="team" origin="manage" fan={fan} />,
    );
  }

  const groupName = (gid: string) => (gid ? (groups.find((g) => g.id === gid)?.name ?? '') : t('Ohne Bezug'));
  return (
    <CardForm
      // Neuer Bezug, neues Formular: „Angaben übernehmen“ gilt je Schaufenster
      key={creating ? `neu-${bezug ?? ''}` : card?.id}
      showcase={frameShowcase}
      founded={(showcases ?? []).filter((s) => s.founder)}
      // Mit Bezug zu einer Gruppe, auch ohne Schaufenster (Maria, 09.12.2026)
      groupLabel={groupId ? (group?.name ?? '') : undefined}
      card={card ?? null}
      userId={currentUserId}
      frame={frame}
      bezug={
        creating && free ? (
          <BezugPicker value={bezug ?? NONE} options={free.map((gid) => ({ key: gid, label: groupName(gid) }))} onChange={setBezug} />
        ) : (
          <Text style={styles.body}>{group ? t('Gruppe {name}', { name: group.name }) : t('Ohne Bezug')}</Text>
        )
      }
      onSave={(input, sync) => savePersonCard(card?.id ?? null, creating ? bezug || null : null, currentUserId, input).then(async (saved) => {
        // Beim Ausschalten zuerst der Schalter, sonst überschriebe der Abgleich die eben eingetragenen Angaben
        if (sync !== saved.fromShowcase) return setCardFromShowcase(saved.id, sync);
        return saved;
      })}
      onSaved={(saved) => {
        setSavedCount((n) => n + 1);
        if (creating) return router.replace({ pathname: '/visitenkarten/[id]', params: { id: saved.id } });
        // Live gespeichert: Das Formular bleibt offen, die Ansicht zeigt beim Zurückgehen den neuen Stand
        setCard(saved);
      }}
      onDeleted={() => router.replace('/visitenkarten')}
    />
  );
}

/** Bezug beim Anlegen (Regel-Doc O2): Auswahl wie überall (Dropdown), voreingestellt steht oben */
function BezugPicker({ value, options, onChange }: { value: string; options: { key: string; label: string }[]; onChange: (key: string) => void }) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.key === value)?.label ?? '';
  return (
    <View style={styles.fields}>
      <Dropdown
        open={open}
        onToggle={() => setOpen(!open)}
        showLabel={current}
        closeLabel={current}
        options={options.map((o) => ({
          key: o.key || 'ohne',
          label: o.label,
          noTranslate: !!o.key,
          selected: o.key === value,
          onPress: () => {
            onChange(o.key);
            setOpen(false);
          },
        }))}
      />
      <Text style={styles.meta}>
        {t('Mit Bezug steht die Karte im Rahmen des Schaufensters der Gruppe. Verlässt Du die Gruppe, ist diese Karte weg. Zur Auswahl stehen Gruppen mit der Stufe „Etwas exklusiver“.')}
      </Text>
    </View>
  );
}

function CardForm({
  showcase,
  founded,
  groupLabel,
  card,
  userId,
  frame,
  bezug,
  onSave,
  onSaved,
  onDeleted,
}: {
  showcase: Showcase | null;
  /** Schaufenster, die Du gegründet hast: Dort kann das Ausblenden hier mitwirken (showcase_founder_hides) */
  founded: Showcase[];
  /** Name der Gruppe bei einer Karte mit Bezug, für „Sichtbar für Mitglieder der Gruppe ‹Name›“ */
  groupLabel?: string;
  card: TeamCardPerson | null;
  userId: string;
  frame: Frame;
  bezug: React.ReactNode;
  onSave: (input: Parameters<typeof savePersonCard>[3], sync: boolean) => Promise<TeamCardPerson>;
  onSaved: (card: TeamCardPerson) => void;
  onDeleted: () => void;
}) {
  const router = useRouter();
  /**
   * Angaben aus dem Schaufenster übernehmen (Daria, 02.12.2026: „Beides“, sofort und als Schalter der Entkopplung; V6:
   * nur aus dem Schaufenster der verknüpften Gruppe, ohne Bezug kein Schalter). An: Name, Mail, Telefon, Links und Logo
   * kommen aus dem Schaufenster und bleiben abgeglichen. Aus: Die Daten bleiben stehen und lassen sich frei ändern.
   */
  const [sync, setSync] = useState(!!showcase && (card?.fromShowcase ?? false));
  const [form, setForm] = useState<Form>({
    name: card?.name ?? '',
    role: card?.role ?? '',
    email: card?.email ?? '',
    phone: card?.phone ?? '',
  });
  const [links, setLinks] = useState<string[]>(card?.links.length ? card.links : ['']);
  // `null`: entfernt; undefined: nie gesetzt
  const [photo, setPhoto] = useState<ImageSource | null | undefined>(card?.photo);
  const [photoCrop, setPhotoCrop] = useState<string>();
  // Mail und Telefon starten ausgeblendet: Dann zeigt sie nur ein frischer Link zur Digitalen Visitenkarte, 2 Stunden
  // nach dem Teilen. Wer sie für alle mit dem Link zeigen will, schaltet bewusst ein (Maria, 09.12.2026)
  const [hidden, setHidden] = useState<('email' | 'phone')[]>(card?.hidden ?? ['email', 'phone']);
  const [hiddenLinks, setHiddenLinks] = useState<boolean[]>((card?.links.length ? card.links : ['']).map((l) => !!card?.hiddenLinks?.includes(l)));
  // Link löschen wie im Schaufenster (Maria, 21.12.2026): Die Wahl der Zeile geht mit, der letzte Link wird nur geleert
  const removeLink = (i: number) => {
    const drop = <T,>(all: T[]) => (all.length > 1 ? all.filter((_, k) => k !== i) : all);
    setLinks((all) => (all.length > 1 ? drop(all) : ['']));
    setHiddenLinks((all) => (links.length > 1 ? drop(links.map((_, k) => !!all[k])) : [false]));
    requestSave(`link-${Math.max(0, Math.min(i, links.length - 2))}`);
  };
  const deskForm = useDesktop().desktop;
  // Geänderte Schalter „Sichtbar für … Follower des Schaufensters“ je Schaufenster (card_only), gespeichert mit der Karte
  const [showcaseCardOnly, setShowcaseCardOnlyState] = useState<Record<string, CardOnlyField[]>>({});
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  /**
   * Live speichern, sobald es die Karte gibt (Maria Arkadieff, 2026-12-21, Regel „So speichern Formulare“ in
   * design/UX_UI_Regeln.md, Muster aus `schaufenster/[id]/bearbeiten`): Ein Textfeld speichert beim Verlassen, ein
   * Schalter, das Foto und das Löschen eines Links sofort; dann steht am Feld „✓ Gespeichert“. Das Anlegen behält
   * „Karte anlegen“. Wer die Seite verlässt, ehe ein Feld gespeichert hat, dem speichert sie den Rest ohne Rückfrage;
   * Mail und Telefon, die dabei neu sichtbar würden, bleiben ausgeblendet (die sichere Wahl der Rückfrage).
   */
  const live = !!card;
  const saves = useSaveMarks();
  const [saveTick, setSaveTick] = useState(0);
  // Felder, die seit dem letzten Speichern verlassen oder umgeschaltet wurden
  const pending = useRef<Set<string>>(new Set());
  const requestSave = (key: string) => {
    if (!live) return;
    pending.current.add(key);
    setSaveTick((n) => n + 1);
  };
  const autosave = (key: string) => (live ? { onBlur: () => requestSave(key), saveState: saves.mark(key) } : {});
  // Zuletzt gespeicherter Stand, sofort nach jedem Speichern (die Eigenschaft `card` folgt erst beim nächsten Rendern)
  const savedRef = useRef<TeamCardPerson | null>(card);
  // Foto, das schon geschickt ist: nicht bei jedem Speichern neu hochladen
  const sentPhoto = useRef<ImageSource | null | undefined>(card?.photo);
  // Mail oder Telefon, deren Schalter „Sichtbar für alle …“ eben mit „Trotzdem öffentlich“ bestätigt wurde: keine
  // zweite Rückfrage für dieselbe Wahl
  const confirmed = useRef<Set<'email' | 'phone'>>(new Set());
  // Schalter der Schaufenster (card_only), die schon gespeichert sind
  const appliedCardOnly = useRef<Record<string, CardOnlyField[]>>({});

  const set = (key: keyof Form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const nameOk = sync || !!form.name.trim();
  const emailOk = sync || !form.email.trim() || isEmail(form.email);
  const phoneOk = sync || !form.phone.trim() || PHONE_PATTERN.test(form.phone.trim());
  const linkOk = (l: string) => !l.trim() || /^https:\/\/\S+$/i.test(l.trim());
  const linksOk = sync || links.every(linkOk);

  const switchSync = (on: boolean) => {
    setSync(on);
    requestSave('sync');
    if (on || !showcase) return;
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
      onRemove: photo
        ? () => {
            setPhoto(null);
            requestSave('foto');
          }
        : undefined,
      extra: uriOf(photo) ? { text: t('Ausschnitt ändern'), onPress: () => setPhotoCrop(uriOf(photo)) } : undefined,
    });

  const save = async () => {
    // Vor dem Speichern: Werden Mail oder Telefon neu öffentlich, erst die Rückfrage mit dem Satz über Suchmaschinen
    // (Daria, 03.12.2026). Bei „Angaben übernehmen“ entscheidet das Schaufenster, dort fragt sein Formular.
    let wantHiddenNow = hidden;
    if (!(sync && showcase)) {
      const fields = newlyPublic(
        { email: { value: card?.email, hidden: card?.hidden?.includes('email') }, phone: { value: card?.phone, hidden: card?.hidden?.includes('phone') } },
        { email: { value: form.email, hidden: hidden.includes('email') }, phone: { value: form.phone, hidden: hidden.includes('phone') } },
      ).filter((f): f is 'email' | 'phone' => f !== 'address');
      const answer = await askPublish(fields, 'card');
      if (answer === 'cancel') return;
      if (answer === 'hide') {
        wantHiddenNow = [...hidden.filter((f) => !fields.includes(f)), ...fields];
        setHidden(wantHiddenNow);
      }
    }
    setBusy(true);
    setFailed(null);
    try {
      if (card?.fromShowcase && !sync) await setCardFromShowcase(card.id, false);
      const on = sync && !!showcase;
      const saved = await onSave(
        {
          name: on ? showcase!.name.slice(0, 60) : form.name,
          role: form.role,
          photo: on ? undefined : (photo ?? undefined),
          photoPath: on || photo === null ? undefined : card?.photoPath,
          email: on ? '' : form.email,
          phone: on ? '' : form.phone,
          links: on ? [] : links.map((l) => l.trim()).filter(Boolean),
        },
        on,
      );
      // Ausblenden danach, denn es gilt nur für Links, die schon auf der Karte stehen
      const linksHidden = on ? [] : links.map((l, i) => (hiddenLinks[i] ? l.trim() : '')).filter(Boolean);
      const wantHidden = on ? [] : wantHiddenNow;
      const changed = wantHidden.join() !== (saved.hidden ?? []).join() || linksHidden.join() !== (saved.hiddenLinks ?? []).join();
      const result = changed ? await setPersonCardHidden(saved.id, wantHidden, linksHidden) : saved;
      // Schalter der Schaufenster nur, wo sie beim Speichern zu sehen sind: unter einer ausgeblendeten, gekoppelten Angabe
      for (const s of founded) {
        const next = showcaseCardOnly[s.id];
        if (!next) continue;
        const live: CardOnlyField[] = (['email', 'phone'] as const).filter((f) => wantHidden.includes(f) && coupledShowcases(f).includes(s));
        const merged = [...s.cardOnly.filter((f) => !live.includes(f)), ...next.filter((f) => live.includes(f))];
        if ([...merged].sort().join() !== [...s.cardOnly].sort().join()) await setShowcaseCardOnly(s.id, merged);
      }
      onSaved(result);
    } catch (error) {
      setFailed((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  /**
   * Live speichern (s. `requestSave`): vergleicht mit dem zuletzt gespeicherten Stand und schickt nur, was sich
   * geändert hat. Ungültige Angaben bleiben liegen, der Fehler steht am Feld, der Rest speichert. Werden Mail oder
   * Telefon neu sichtbar für alle mit dem Link, kommt beim Verlassen des Felds dieselbe Rückfrage wie bisher beim
   * Speichern; „Abbrechen“ setzt die Angabe auf den gespeicherten Stand zurück.
   */
  const persist = async ({ leaving }: { leaving: boolean }) => {
    const base = savedRef.current;
    if (!base) return;
    const keys = [...pending.current];
    pending.current = new Set();
    const agreed = confirmed.current;
    confirmed.current = new Set();
    const on = sync && !!showcase;
    const trimmed = (v?: string) => (v ?? '').trim();
    // Ungültige Angaben speichern nicht: Für sie bleibt der gespeicherte Wert
    let next = {
      name: form.name.trim() ? form.name : base.name,
      role: form.role,
      email: !form.email.trim() || isEmail(form.email) ? form.email : (base.email ?? ''),
      phone: !form.phone.trim() || PHONE_PATTERN.test(form.phone.trim()) ? form.phone : (base.phone ?? ''),
    };
    const validLinks = links.every(linkOk);
    const cleanLinks = validLinks ? links.map((l) => l.trim()).filter(Boolean) : base.links;
    let wantHidden = hidden;
    if (!on) {
      const fields = newlyPublic(
        { email: { value: base.email, hidden: base.hidden?.includes('email') }, phone: { value: base.phone, hidden: base.hidden?.includes('phone') } },
        { email: { value: next.email, hidden: hidden.includes('email') }, phone: { value: next.phone, hidden: hidden.includes('phone') } },
      ).filter((f): f is 'email' | 'phone' => (f === 'email' || f === 'phone') && !agreed.has(f));
      const answer = leaving ? 'hide' : await askPublish(fields, 'card');
      if (answer === 'hide') {
        wantHidden = [...hidden.filter((f) => !fields.includes(f)), ...fields];
        if (!leaving) setHidden(wantHidden);
      }
      if (answer === 'cancel') {
        // Zurück auf den gespeicherten Stand der genannten Angaben, der Rest speichert
        const back = Object.fromEntries(fields.map((f) => [f, base[f] ?? '']));
        next = { ...next, ...back };
        wantHidden = [...hidden.filter((f) => !fields.includes(f)), ...(base.hidden ?? []).filter((f) => fields.includes(f))];
        setForm((f) => ({ ...f, ...back }));
        setHidden(wantHidden);
      }
    }
    const photoChanged = photo !== sentPhoto.current;
    const cardChanged =
      on !== !!base.fromShowcase ||
      trimmed(next.role) !== trimmed(base.role) ||
      (!on &&
        (trimmed(next.name) !== trimmed(base.name) ||
          trimmed(next.email) !== trimmed(base.email) ||
          trimmed(next.phone) !== trimmed(base.phone) ||
          cleanLinks.join('\n') !== base.links.join('\n') ||
          photoChanged));
    const linksHidden = on ? [] : validLinks ? links.map((l, i) => (hiddenLinks[i] ? l.trim() : '')).filter(Boolean) : (base.hiddenLinks ?? []);
    const hiddenNow = on ? [] : wantHidden;
    // Schalter der Schaufenster nur, wo sie zu sehen sind: unter einer ausgeblendeten, gekoppelten Angabe
    const cardOnlyChanges = founded
      .map((s) => {
        const chosen = showcaseCardOnly[s.id];
        if (!chosen) return null;
        const stored = appliedCardOnly.current[s.id] ?? s.cardOnly;
        const shownHere: CardOnlyField[] = (['email', 'phone'] as const).filter((f) => hiddenNow.includes(f) && coupledShowcases(f).includes(s));
        const merged = [...stored.filter((f) => !shownHere.includes(f)), ...chosen.filter((f) => shownHere.includes(f))];
        return [...merged].sort().join() === [...stored].sort().join() ? null : { id: s.id, merged };
      })
      .filter((c): c is { id: string; merged: CardOnlyField[] } => !!c);
    const sortedSame = (a: string[], b: string[]) => [...a].sort().join('\n') === [...b].sort().join('\n');
    const hiddenChanged = !sortedSame(hiddenNow, base.hidden ?? []) || !sortedSame(linksHidden, base.hiddenLinks ?? []);
    if (!cardChanged && !hiddenChanged && !cardOnlyChanges.length) return;
    const work = (async () => {
      let saved = base;
      if (cardChanged) {
        if (base.fromShowcase && !on) await setCardFromShowcase(base.id, false);
        saved = await onSave(
          {
            name: on ? showcase!.name.slice(0, 60) : next.name,
            role: next.role,
            // Das Foto geht nur neu hoch, wenn es sich geändert hat; sonst bleibt der gespeicherte Pfad
            photo: on || photo === null ? undefined : photoChanged ? (photo ?? undefined) : base.photo,
            photoPath: on || photo === null ? undefined : base.photoPath,
            email: on ? '' : next.email,
            phone: on ? '' : next.phone,
            links: on ? [] : cleanLinks,
          },
          on,
        );
      }
      // Ausblenden danach, denn es gilt nur für Links, die schon auf der Karte stehen
      if (!sortedSame(hiddenNow, saved.hidden ?? []) || !sortedSame(linksHidden, saved.hiddenLinks ?? [])) {
        saved = await setPersonCardHidden(saved.id, hiddenNow, linksHidden);
      }
      for (const c of cardOnlyChanges) {
        await setShowcaseCardOnly(c.id, c.merged);
        appliedCardOnly.current[c.id] = c.merged;
      }
      return saved;
    })();
    keys.forEach((k) => saves.track(k, work));
    if (!leaving) setFailed(null);
    try {
      const saved = await work;
      if (cardChanged) sentPhoto.current = photo;
      savedRef.current = saved;
      onSaved(saved);
    } catch (error) {
      if (!leaving) setFailed((error as Error).message);
    }
  };

  // Ohne eigene Angabe steht die des Schaufensters auf der Karte; ohne Schaufenster bleibt das Feld einfach leer
  // Wortlaut Daria, 07.12.2026: „Wenn leer, steht auf der Karte die Emailadresse, die für das Schaufenster Auentee
  // hinterlegt ist“; „Digitale Visitenkarte“ statt „Karte“ nach ihrer Begriffsliste
  const fromShowcase = (field: 'email' | 'phone') =>
    showcase
      ? t(
          field === 'email'
            ? 'Bleibt das Feld leer, steht auf der Digitalen Visitenkarte die E-Mail-Adresse, die für das Schaufenster {name} hinterlegt ist.'
            : 'Bleibt das Feld leer, steht auf der Digitalen Visitenkarte die Telefonnummer, die für das Schaufenster {name} hinterlegt ist.',
          { name: showcase.name },
        )
      : undefined;
  // Unter Mail, Telefon und jedem Link dieselbe PrivacyOption wie im Schaufenster (O4). Schalter an: Alle, die die Karte
  // über ihren Link öffnen, sehen die Angabe dauerhaft; aus: nur in den 2 Stunden nach dem Teilen (Maria, 09.12.2026).
  // Mit Bezug sehen Mitglieder der Gruppe immer alles, wie beim Schaufenster (Maria, 09.12.2026); das sagt der Text.
  const hiddenText = groupLabel ? t(REACH.groupAndLink, { name: groupLabel }) : t(REACH.shareLink);
  // Gekoppelt (Fund 5, Migration 20261209001000, showcase_founder_hides): Was hier ausgeblendet ist, blendet die Datenbank
  // auch in jedem Schaufenster aus, das Du gegründet hast und das denselben Schlüssel oder dieselbe Angabe hat. Dieselbe
  // Prüfung, am Stand des Formulars. Mit „Angaben übernehmen“ steht hier kein Kontakt, deshalb fehlt from_showcase.
  const coupledShowcases = (field: 'email' | 'phone') => {
    const value = form[field].trim();
    const same = (v?: string) => {
      const saved = (v ?? '').trim();
      return !!saved && (field === 'email' ? saved.toLowerCase() === value.toLowerCase() : saved === value);
    };
    return founded.filter((s) => (!!card?.cardKey && s.cardKey === card.cardKey) || same(s[field]));
  };
  // „A und B“, „A, B und C“
  const andList = (items: string[]) => (items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} ${t('und')} ${items[items.length - 1]}`);
  // Ein Absatz und darunter alle Schalter, die hier wirken (Maria Arkadieff, 2026-12-09, Regel „Schalter sind dort
  // bedienbar, wo sie wirken“): der Deiner Digitalen Visitenkarte und bei „Etwas exklusiver“ und „Konspirativ“ der
  // Follower-Schalter jedes gekoppelten Schaufensters, mit dessen Namen. Ohne Follower-Schalter („Demokratisch“) und
  // wenn die Angabe hier sichtbar ist, gilt der übliche Text.
  const hideHint = (field: 'email' | 'phone', note?: string) => {
    const setFieldHidden = (off: boolean) => {
      setHidden((all) => (off ? [...all.filter((f) => f !== field), field] : all.filter((f) => f !== field)));
      // Sichtbar geschaltet heißt: Die Warnung am Schalter ist mit „Trotzdem öffentlich“ bestätigt
      if (!off) confirmed.current.add(field);
      requestSave(field);
    };
    const hiddenNow = hidden.includes(field);
    const coupled = coupledShowcases(field);
    const withFollowers = coupled.filter((s) => s.visibility !== 'public' && s.cardReady && s.switches.online);
    const cardOnlyOf = (s: Showcase) => showcaseCardOnly[s.id] ?? s.cardOnly;
    const level = (s: Showcase) => s.visibility as 'invite' | 'hidden';
    const switches: PrivacySwitch[] = [
      { label: REACH.card, value: !hiddenNow, onChange: (on) => setFieldHidden(!on), warnAt: true, warning: publishWarning(field, 'card') },
      ...withFollowers.map(
        (s): PrivacySwitch => ({
          label: t(SHOW_SWITCH_NAMED[level(s)], { name: s.name }),
          value: !cardOnlyOf(s).includes(field),
          onChange: (on) => {
            setShowcaseCardOnlyState((all) => ({ ...all, [s.id]: [...cardOnlyOf(s).filter((f) => f !== field), ...(on ? [] : [field])] }));
            requestSave(field);
          },
          shown: hiddenNow,
        }),
      ),
    ];
    // Der Absatz nennt nur Schaufenster, deren Schalter hier steht (Maria Arkadieff, 2026-12-10: „Party Party hier
    // nicht erwähnen“). Wo die Angabe sonst noch wirkt, ist ein eigener Hinweis (Documentation, app/TODO.md).
    const text = ([shown, ...followers]: boolean[]) => {
      if (shown) return t(REACH.card);
      if (!withFollowers.length) return hiddenText;
      const seeing = withFollowers.filter((_, i) => followers[i]);
      const [one] = withFollowers;
      if (withFollowers.length === 1) return t(seeing.length ? COUPLED_CARD_FOLLOWERS[level(one)][field] : COUPLED_CARD[field], { name: one.name });
      const all = t(COUPLED_CARD_MANY[field], { names: andList(withFollowers.map((s) => s.name)) });
      return seeing.length ? t(COUPLED_CARD_EXCEPT, { text: all, list: andList(seeing.map((s) => t(FOLLOWERS_OF[level(s)], { name: s.name }))) }) : all;
    };
    return {
      helper: <PrivacyOption text={text} note={note} reveal={focusedField === field} switches={switches} />,
      onFocus: () => setFocusedField(field),
    };
  };
  const linkHint = (i: number) => ({
    helper: (
      <PrivacyOption
        text={([web]) => (web ? t(REACH.card) : hiddenText)}
        note={i === 0 && showcase ? t('Steht vor den Links des Schaufensters.') : undefined}
        reveal={focusedField === `link-${i}`}
        switches={[
          {
            label: REACH.card,
            value: !hiddenLinks[i],
            onChange: (on) => {
              setHiddenLinks((all) => links.map((_, k) => (k === i ? !on : !!all[k])));
              requestSave(`link-${i}`);
            },
          },
        ]}
      />
    ),
    onFocus: () => setFocusedField(`link-${i}`),
  });

  return frame(
    <View style={styles.form}>
      <AvatarCropper
        uri={photoCrop}
        onCancel={() => setPhotoCrop(undefined)}
        onDone={(uri) => {
          setPhotoCrop(undefined);
          setPhoto({ uri });
          requestSave('foto');
        }}
      />
      <Text style={styles.body}>
        {showcase
          ? t('Deine Karte zeigt Dich mit {name} als Rahmen. Adresse, Öffnungszeiten, Services und Logo kommen vom Schaufenster.', { name: showcase.name })
          : t('Deine Karte zeigt nur Dich: Name, Rolle, Foto, Kontakt und Links. Pflicht ist nur der Name.')}
      </Text>
      {/* Abschnitte wie auf „Funktionen“ und „Inhalte bearbeiten“ (SettingsSections, Daria, 2026-12-02) */}
      <SettingsSections>
      <FieldGroup heading label={t('Bezug')}>
        {bezug}
      </FieldGroup>
      {showcase ? (
      <FieldGroup heading label={t('Aus dem Schaufenster')}>
        <SwitchRow
          label={t('Angaben aus {name} übernehmen', { name: showcase.name })}
          description={
            sync
              ? t('Name, Mail, Telefon, Links und Logo kommen aus „{name}“ und bleiben gleich. Du kannst sie dort ändern.', { name: showcase.name })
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
      ) : null}
      <FieldGroup heading label={t('Du')}>
        <View style={styles.fields}>
          {sync ? null : (
            <>
          <View>
            <ImageSlot label={t('Foto')} round image={photo ?? undefined} onPress={pickPhoto} onDrop={(p) => setPhotoCrop(uriOf(p))} />
            {saves.mark('foto') ? (
              <View style={styles.photoMark} pointerEvents="none">
                <SaveMark state={saves.mark('foto')} />
              </View>
            ) : null}
          </View>
          {showcase ? <Text style={styles.meta}>{t('Ohne Foto steht das Logo des Schaufensters auf der Karte.')}</Text> : null}
          <TextField
            label={t('Name')}
            required
            value={form.name}
            onChangeText={set('name')}
            maxLength={60}
            placeholder="Mia Muster"
            helperText={t('Steht so auf der Karte. Dein Deckname in KiezCoins bleibt davon getrennt.')}
            error={live && !form.name.trim() ? t('Bleibt das Feld leer, bleibt der bisherige Name gespeichert.') : undefined}
            {...NAME_FIELD}
            {...autosave('name')}
          />
            </>
          )}
          <TextField label={t('Rolle')} value={form.role} onChangeText={set('role')} maxLength={60} placeholder={t('Inhaberin, Barista, Vorstand …')} {...autosave('role')} />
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
            {...hideHint('email', fromShowcase('email'))}
            {...autosave('email')}
            error={emailOk ? undefined : t('Bitte eine E-Mail-Adresse wie mia@kiezblick.de eintragen')}
          />
          <TextField
            label={t('Telefon')}
            value={form.phone}
            onChangeText={set('phone')}
            maxLength={30}
            placeholder="0341 123456"
            {...PHONE_FIELD}
            {...hideHint('phone', fromShowcase('phone'))}
            {...autosave('phone')}
            error={phoneOk ? undefined : t('Bitte nur Ziffern, Leerzeichen und + ( ) / - eintragen')}
          />
          <View style={styles.links}>
            {links.map((l, i) => (
              <View key={i} style={styles.linkItem}>
              <View style={styles.linkField}>
              <TextField
                label={links.length > 1 ? t('Eigener Link {n}', { n: i + 1 }) : t('Eigener Link')}
                value={l}
                onChangeText={(v) => setLinks((all) => all.map((x, k) => (k === i ? v : x)))}
                maxLength={300}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                placeholder="https://linkedin.com/in/mia"
                {...linkHint(i)}
                {...autosave(`link-${i}`)}
                error={linkOk(l) ? undefined : t('Der Link beginnt mit https://')}
              />
              </View>
              {links.length > 1 || l.trim() ? (
                <View style={styles.linkRemove}>
                  <BadgeButton label="Löschen" icon="close" accessibilityLabel={t('Link {n} löschen', { n: i + 1 })} onPress={() => removeLink(i)} />
                </View>
              ) : null}
              </View>
            ))}
            {links.length < PERSON_LINKS_MAX ? (
              <Button label={t('Weiteren Link hinzufügen')} icon="plus" variant="ghost" style={[styles.addLink, deskForm ? styles.addLinkDesk : null]} onPress={() => {
                setLinks((all) => [...all, '']);
                setHiddenLinks((all) => [...all, false]);
              }} />
            ) : null}
          </View>
        </View>
      </FieldGroup>
      )}
      </SettingsSections>
      {failed ? <Notice variant="warning" message={failed} onClose={() => setFailed(null)} /> : null}
      {card ? <DeleteCard cardId={card.id} onDeleted={onDeleted} /> : null}
      {live ? <LiveSave tick={saveTick} persist={persist} /> : null}
    </View>,
    // Nur das Anlegen hat einen Knopf (Regel „So speichern Formulare“), bearbeitet wird live
    live ? undefined : <Button label={t('Karte anlegen')} busy={busy} disabled={!nameOk || !emailOk || !phoneOk || !linksOk} onPress={save} />,
  );
}

function DeleteCard({ cardId, onDeleted }: { cardId: string; onDeleted: () => void }) {
  const [failed, setFailed] = useState<string | null>(null);
  const remove = async () => {
    try {
      await deleteCard(cardId);
      onDeleted();
    } catch (error) {
      setFailed((error as Error).message);
    }
  };
  const ask = () =>
    Alert.alert(t('Karte löschen?'), t('Deine Angaben verschwinden. Wer Deinen alten Link oder QR-Code öffnet, sieht sie nicht mehr.'), [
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
  // Feld und „Löschen ✕“ nebeneinander, die Pille mittig auf Höhe des Eingabefelds (wie im Schaufenster)
  linkItem: { flexDirection: 'row', alignItems: 'flex-start', gap: space[8] },
  linkField: { flex: 1 },
  linkRemove: { paddingTop: SIDE_PILL_TOP },
  // „✓ Gespeichert“ rechts oben neben dem Foto, wie an den Bildern des Schaufensters
  photoMark: { position: 'absolute', top: 0, right: 0 },
  // Rechtsbündig, das Plus mittig unter dem Kreuz der Pille (Maria, 21.12.2026)
  addLink: { alignSelf: 'flex-end', marginRight: -ghostUnderPill(space[24]) },
  addLinkDesk: { marginRight: -ghostUnderPill(space[12]) },
  ways: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[8] },
  body: { ...text.body, color: color.text.primary },
  meta: { ...text.caption, color: color.text.secondary },
}));

import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { ScrollView } from "@kiezcoins/ui/components/Scroll";
import { Image } from "expo-image";
import { useRouter } from "expo-router";

import { useRequireKiez } from "../../data/kiez";
import { useStore } from "../../data/store";
import { t } from "@kiezcoins/sprache/texts";
import type { Challenge } from "../../data/types";
import { themed, color, radius, size, space, text, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { Icon } from "@kiezcoins/ui/components/icons/Icon";
import { Text } from "@kiezcoins/ui/components/T";

type Props = {
  /** 'private' (Reiter „Privat“), 'public' (Kiez und Überall) oder die id der Gruppe */
  target: "private" | "public" | string;
  /** Schließt das Erstellen-Blatt, bevor der Entwurf aufgeht */
  onClose: () => void;
};

/** Entwürfe, die zum gewählten Modus passen, neueste zuerst */
function useDrafts(target: Props["target"]) {
  const { challenges, currentUserId } = useStore();
  return challenges
    .filter((c) => c.status === "draft" && c.authorId === currentUserId)
    .filter((c) =>
      target === "private"
        ? !!c.private
        : target === "public"
          ? !c.private && !c.groupId
          : c.groupId === target,
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Entwürfe beim Posten (Daria, 30.10.2026): oben im Erstellen-Blatt eine Zeile „Deine Entwürfe“ mit Kacheln
 * zum Wischen. Ein Tipp öffnet den Entwurf wie in „Meine Posts“. Ohne Entwürfe fehlt die Zeile.
 * Seit 2026-11-02 dezent: zugeklappt nur eine leise Zeile mit Pfeil, ein Tipp klappt die Kacheln auf (Daria).
 */
export function DraftStrip({ target, onClose }: Props) {
  const router = useRouter();
  const requireKiez = useRequireKiez();
  const drafts = useDrafts(target);
  const [open, setOpen] = useState(false);
  if (!drafts.length) return null;

  // Wie openDraft in manage.tsx
  const openDraft = (c: Challenge) => {
    if (c.type === "before_after") {
      onClose();
      router.push({ pathname: "/before-after/[id]", params: { id: c.id } });
    } else if (c.groupId) {
      onClose();
      router.push({
        pathname: "/groups/[id]/task",
        params: { id: c.groupId, draftId: c.id },
      });
    } else if (requireKiez()) {
      onClose();
      router.push({
        pathname: "/challenge/create/step-1",
        params: { draftId: c.id },
      });
    }
  };

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
        hitSlop={8}
        style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
      >
        <Text
          style={styles.toggleText}
        >{`${t("Deine Entwürfe")} · ${drafts.length}`}</Text>
        <View style={open ? styles.chevronUp : styles.chevronDown}>
          <Icon name="chevron-right" size={14} color={color.icon.trail ?? color.text.secondary} />
        </View>
      </Pressable>
      {open ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.row}
          style={styles.bleed}
        >
          {drafts.map((c) => {
            const photo = c.image ?? c.imageBefore;
            return (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                accessibilityLabel={t("{title} öffnen", {
                  title: c.title || t("Ohne Titel"),
                })}
                onPress={() => openDraft(c)}
                style={({ pressed }) => [
                  styles.tile,
                  pressed && styles.pressed,
                ]}
              >
                {photo ? (
                  <Image
                    source={photo}
                    style={styles.thumb}
                    contentFit="cover"
                  />
                ) : (
                  <View style={[styles.thumb, styles.thumbEmpty]}>
                    <Icon
                      name="camera"
                      size={size.icon}
                      color={color.text.secondary}
                    />
                  </View>
                )}
                <Text style={styles.title} numberOfLines={2}>
                  {c.title || "Ohne Titel"}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
}

const THUMB = 44;

const styles = themed(() => StyleSheet.create({
  toggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    alignSelf: "flex-start",
    minHeight: 32,
  },
  toggleText: { ...text.small, color: color.text.secondary },
  chevronDown: { transform: [{ rotate: "90deg" }] },
  chevronUp: { transform: [{ rotate: "-90deg" }] },
  // Kacheln laufen bis an den Rand des Blatts
  bleed: { marginHorizontal: -space[16] },
  row: { gap: space[8], paddingHorizontal: space[16], paddingTop: space[4] },
  // Entwürfe als flex-row zum Wischen: jede Kachel gleich breit, unabhängig vom Text
  tile: {
    width: 176,
    flexDirection: "row",
    alignItems: "center",
    gap: space[8],
    padding: space[8],
    borderRadius: radius.md,
    backgroundColor: color.bg.surface,
  },
  pressed: { opacity: 0.7 },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.sm },
  thumbEmpty: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.bg.screen, ...groundStyle,
  },
  title: { ...text.body, color: color.text.primary, flex: 1 },
}));

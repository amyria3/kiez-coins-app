import { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';

import type { BadgeKind } from '../data/badges';
import { webBase } from '../lib/webBase';

/**
 * Bild einer Abzeichen-Karte (Daria, 2026-12-02): das Meer ohne Objekt („Animation ohne Objekt“) als rechteckiger
 * Ausschnitt aus der runden Szene (870 × 819). Der Ausschnitt liegt ganz in der Scheibe; seine Höhe ist je Abzeichen so
 * gewählt, dass die Wellen im unteren Drittel stehen. Tiefer geht nicht, dort wird die Scheibe zu schmal.
 * Native: eigenes Video je Abzeichen (`scripts/animationen/karten.sh`, gleicher Ausschnitt). Web: die SVG selbst,
 * verschoben und beschnitten.
 */
export const CARD_CROP = {
  x: 130,
  w: 610,
  h: 390,
  /** Muss zu `CARD_Y` in scripts/animationen/kframes.mjs passen */
  y: { pionier: 250, lotse: 210, anfuehrer: 260, seebaer: 210, macher: 260 } as Record<BadgeKind, number>,
};
const SCENE_W = 870;
const SCENE_H = 819;

const VIDEOS: Record<BadgeKind, number> = {
  pionier: require('../../assets/abzeichen/pionier-karte.mp4'),
  lotse: require('../../assets/abzeichen/lotse-karte.mp4'),
  anfuehrer: require('../../assets/abzeichen/anfuehrer-karte.mp4'),
  seebaer: require('../../assets/abzeichen/seebaer-karte.mp4'),
  macher: require('../../assets/abzeichen/macher-karte.mp4'),
};

/** Höhe des Bilds bei Breite `width` */
export const cardSceneHeight = (width: number) => Math.round((width * CARD_CROP.h) / CARD_CROP.w);

/**
 * `playing`: Nur die vordere Karte im Stapel läuft, die übrigen zeigen ihr erstes Bild. Mit „Bewegung reduzieren“
 * steht jedes Bild still.
 */
export function BadgeCardScene({ kind, width, radius, playing, still }: { kind: BadgeKind; width: number; radius: number; playing: boolean; still: boolean }) {
  const height = cardSceneHeight(width);
  const frame = { width, height, borderRadius: radius, overflow: 'hidden' as const };
  if (Platform.OS === 'web') {
    const scale = width / CARD_CROP.w;
    return (
      <View style={frame}>
        <Image
          source={{ uri: `${webBase()}/animations/${kind}-meer.svg` }}
          style={{
            position: 'absolute',
            width: SCENE_W * scale,
            height: SCENE_H * scale,
            left: -CARD_CROP.x * scale,
            top: -CARD_CROP.y[kind] * scale,
          }}
          contentFit="fill"
          accessibilityIgnoresInvertColors
        />
      </View>
    );
  }
  return <CardVideo kind={kind} frame={frame} run={playing && !still} />;
}

function CardVideo({ kind, frame, run }: { kind: BadgeKind; frame: { width: number; height: number; borderRadius: number; overflow: 'hidden' }; run: boolean }) {
  const player = useVideoPlayer(VIDEOS[kind], (p) => {
    p.loop = true;
    p.muted = true;
  });
  useEffect(() => {
    if (run) player.play();
    else player.pause();
  }, [run, player]);
  return (
    <View style={frame}>
      <VideoView
        player={player}
        style={{ width: frame.width, height: frame.height }}
        contentFit="cover"
        nativeControls={false}
        playsInline
        surfaceType="textureView"
        useExoShutter={false}
        allowsPictureInPicture={false}
      />
    </View>
  );
}

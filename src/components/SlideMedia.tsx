/**
 * Ein Slide eines Posts: Foto, oder Standbild mit Video (Videos in Posts, Maria Arkadieff, 2026-12-22).
 * Ein Video zeigt erst sein Standbild mit Abspielknopf; Tippen holt den Link (Edge Function `videos`) und spielt es an
 * derselben Stelle mit den Bedienelementen des Systems. Nach den 7 Tagen bleibt nur das Standbild, ohne Knopf.
 * Verlässt man den Slide (`active` false), endet das Abspielen und das Standbild kehrt zurück.
 * `bare`: Der Slide liegt schon in einer Taste (Vollbild auf dem Handy). Dann zeigt er nur das Zeichen, und die Taste
 * startet das Video über `playRequest`; im Web darf ein <button> keinen zweiten enthalten.
 */
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { Image, type ImageLoadEventData } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';

import { t } from '../data/texts';
import { videoOf, videoPlayable, type VideoRef } from '../data/video';
import { videoPlayUrl } from '../data/remote/videos';
import { PlayBadge } from './PlayBadge';
import { themed } from '../theme/tokens';

type Props = {
  source: ImageSourcePropType | undefined;
  contentFit: 'cover' | 'contain';
  accessibilityLabel?: string;
  onLoad?: (e: ImageLoadEventData) => void;
  /** Slide ist gerade zu sehen; sonst hält ein laufendes Video an */
  active?: boolean;
  bare?: boolean;
  /** Mit `bare`: Jede neue Zahl startet das Video */
  playRequest?: number;
  /** Meldet, ob das Video gerade an der Stelle des Standbilds steht */
  onPlaying?: (playing: boolean) => void;
};

/** Kann dieser Slide ein Video abspielen? Für die Taste um einen Slide mit `bare` */
export const slidePlayable = (source: ImageSourcePropType | undefined) => videoPlayable(videoOf(source as never));

export function SlideMedia({ source, contentFit, accessibilityLabel, onLoad, active = true, bare, playRequest, onPlaying }: Props) {
  const video = videoOf(source as never);
  const [url, setUrl] = useState<string | null>();
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!active) setUrl(undefined);
  }, [active]);
  useEffect(() => {
    onPlaying?.(!!url);
    // Nur bei Wechsel des Links
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);
  useEffect(() => {
    if (bare && playRequest && active && !url && !loading) play();
    // Nur auf eine neue Anfrage
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playRequest]);
  const poster = <Image source={source} style={StyleSheet.absoluteFill} contentFit={contentFit} onLoad={onLoad} accessibilityLabel={accessibilityLabel} />;
  if (!video || !videoPlayable(video)) return poster;
  async function play() {
    if (!video) return;
    setLoading(true);
    const found = await videoPlayUrl(video).catch(() => null);
    setLoading(false);
    // Liegt bei uns (Speicher oder Funktion), kein Rat zum Wiederholen (Daria, 2026-12-02)
    if (!found) Alert.alert(t('Video lässt sich nicht abspielen'), t('Der Link zum Video kam nicht. Das liegt bei uns.'));
    setUrl(found);
  }
  return (
    <>
      {poster}
      {url ? (
        <PlayingVideo url={url} video={video} contentFit={contentFit} />
      ) : bare ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {loading ? (
            <View style={[StyleSheet.absoluteFill, styles.center]}>
              <ActivityIndicator color="#FFFFFF" />
            </View>
          ) : (
            <PlayBadge size={64} />
          )}
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Video abspielen')}
          onPress={play}
          disabled={loading}
          style={StyleSheet.absoluteFill}
        >
          {loading ? (
            <View style={[StyleSheet.absoluteFill, styles.center]}>
              <ActivityIndicator color="#FFFFFF" />
            </View>
          ) : (
            <PlayBadge size={64} />
          )}
        </Pressable>
      )}
    </>
  );
}

function PlayingVideo({ url, contentFit }: { url: string; video: VideoRef; contentFit: 'cover' | 'contain' }) {
  const player = useVideoPlayer(url, (p) => p.play());
  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit={contentFit}
      nativeControls
      playsInline
      allowsPictureInPicture={false}
    />
  );
}

const styles = themed(() => StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
}));

import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';

export type StartFilmVideoProps = {
  source: number;
  onFirstFrame: () => void;
  onEnd: () => void;
  onError: () => void;
};

/** Startfilm in den Apps: expo-video, ohne Ton und Bedienelemente, ganz zu sehen (`contain`) */
export function StartFilmVideo({ source, onFirstFrame, onEnd, onError }: StartFilmVideoProps) {
  const player = useVideoPlayer(source, (p) => {
    p.muted = true;
    p.loop = false;
    p.play();
  });
  useEffect(() => {
    const end = player.addListener('playToEnd', onEnd);
    const status = player.addListener('statusChange', ({ status }) => {
      if (status === 'error') onError();
    });
    return () => {
      end.remove();
      status.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player]);
  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="contain"
      nativeControls={false}
      playsInline
      surfaceType="textureView"
      useExoShutter={false}
      allowsPictureInPicture={false}
      onFirstFrameRender={onFirstFrame}
    />
  );
}

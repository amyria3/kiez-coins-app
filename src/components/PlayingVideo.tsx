import { StyleSheet } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';

type Props = { url: string; contentFit: 'cover' | 'contain' };

// Spielt ein Video aus einem Post ab, sofort nach dem Antippen
export function PlayingVideo({ url, contentFit }: Props) {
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

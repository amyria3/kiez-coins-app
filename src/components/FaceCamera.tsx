import { StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';

import { parseFacePage, type FacePageMessage } from '../data/faceExpression';
import { WEB_APP_URL } from '../data/groups';
import { themed } from '@kiezcoins/ui/theme/tokens';

/**
 * Kamera für den Stimmungsknopf „Schau mich an“ (Maria Arkadieff, 2026-12-22), iPhone und Android: die Messseite
 * `public/gesicht/` von app.kiezcoins.de in einer WebView. Dort läuft MediaPipe auf dem Gerät; zurück kommen nur
 * gemittelte Zahlen, kein Bild. Die Kamera-Erlaubnis fragt das System mit dem Text aus app.json (expo-image-picker),
 * die Seite selbst fragt nicht noch einmal (`mediaCapturePermissionGrantType`).
 * Web: FaceCamera.web.tsx mit derselben Seite im iframe.
 */
export function FaceCamera({ onMessage }: { onMessage: (m: FacePageMessage) => void }) {
  return (
    <WebView
      source={{ uri: `${WEB_APP_URL}/gesicht/` }}
      style={styles.view}
      containerStyle={styles.view}
      originWhitelist={[WEB_APP_URL]}
      mediaCapturePermissionGrantType="grant"
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      javaScriptEnabled
      // Keine Navigation weg von der Messseite, kein Zoomen, kein Scrollen
      onShouldStartLoadWithRequest={(r) => r.url.startsWith(`${WEB_APP_URL}/gesicht/`)}
      scrollEnabled={false}
      bounces={false}
      setSupportMultipleWindows={false}
      // Ohne Netz oder bei einer Störung lädt die Seite nicht
      onError={() => onMessage({ kiezGesicht: 'fehler', grund: 'laden' })}
      onHttpError={() => onMessage({ kiezGesicht: 'fehler', grund: 'laden' })}
      onMessage={(e) => {
        const m = parseFacePage(e.nativeEvent.data);
        if (m) onMessage(m);
      }}
    />
  );
}

const styles = themed(() => StyleSheet.create({
  view: { flex: 1, backgroundColor: 'transparent' },
}));

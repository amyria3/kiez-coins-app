import { createContext, useContext, useEffect, useState, type ComponentType } from 'react';
import { StyleSheet, View } from 'react-native';
import { useIsFocused, useLocalSearchParams, useNavigation, usePathname } from 'expo-router';

import { renamePath } from '@kiezcoins/ui/lib/backLabel';
import { isShowcaseId, knownShowcaseRef, showcaseRef } from '../../data/showcase';
import { themed, color, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { useLook } from '@kiezcoins/ui/theme/look';

const RouteId = createContext('');

/** Id des Schaufensters der Seite, auch wenn die Adresse den Kurznamen trägt */
export const useShowcaseRouteId = () => useContext(RouteId);

/**
 * Hülle für die Seiten unter `schaufenster/[id]` (Daria, 01.12.2026): Die Adresse zeigt den Kurznamen,
 * `/schaufenster/<kurzname>/visitenkarte` usw. Eine Id in der Adresse (alte Links, Links aus der App) wird durch den
 * Kurznamen ersetzt, ohne neuen Schritt im Verlauf. Die Seite selbst rechnet weiter mit der Id.
 * Lässt sich der Kurzname nicht auflösen (ohne Anmeldung, Beispieldaten), bekommt die Seite den Teil der Adresse, wie er
 * ist, und entscheidet selbst, was sie zeigt.
 */
export function withShowcaseRoute(Page: ComponentType) {
  function ShowcaseRoute() {
    useLook();
    const { id: param = '' } = useLocalSearchParams<{ id: string }>();
    const navigation = useNavigation();
    const pathname = usePathname();
    const focused = useIsFocused();
    const [ref, setRef] = useState<{ id: string; slug: string } | null | undefined>(() => knownShowcaseRef(param));
    useEffect(() => {
      let on = true;
      showcaseRef(param).then(
        (r) => on && setRef(r),
        () => on && setRef(null),
      );
      return () => {
        on = false;
      };
    }, [param]);
    useEffect(() => {
      if (!ref || !ref.slug || ref.slug === param) return;
      // Kein neuer Schritt, also auch keine vorige Seite für „‹ Zurück zu …“ (lib/backLabel.ts)
      if (focused) renamePath(pathname);
      navigation.setParams({ id: ref.slug } as never);
    }, [ref, param, navigation, focused, pathname]);
    // Ein Kurzname wird erst aufgelöst; eine Id kann die Seite gleich laden
    if (ref === undefined && !isShowcaseId(param)) return <View style={styles.screen} />;
    const id = ref?.id ?? param;
    return (
      <RouteId.Provider value={id}>
        <Page key={id} />
      </RouteId.Provider>
    );
  }
  return ShowcaseRoute;
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle },
}));

import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { handShapePath } from './handShape';

/**
 * Rand einer Pille in der gezeichneten Form (handShape.ts), wie die Knöpfe im Kiez-Look und die kleinen Knöpfe in
 * „Struktur“ (Daria, 01.12.2026: „In diesem Look bitte konsistent die gezeichnete Form nehmen“, „Buttons!“). Liegt
 * hinter dem Inhalt und füllt die Pille ganz aus. In Looks ohne Handzeichnung (Mono) zeichnet handShapePath eine glatte
 * Pille, die Pille sieht dort aus wie vorher mit CSS-Rand.
 */
export function HandOutline({ line, width, fill }: { line?: string; width: number; fill?: string }) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setBox((b) => (b && b.w === w && b.h === h ? b : { w, h }));
  };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={onLayout}>
      {box ? (
        <Svg width={box.w} height={box.h}>
          <Path d={handShapePath(box.w, box.h, line ? width / 2 : 0)} fill={fill ?? 'none'} stroke={line} strokeWidth={line ? width : 0} />
        </Svg>
      ) : null}
    </View>
  );
}

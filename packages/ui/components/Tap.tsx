import { useRef } from 'react';
import { Pressable, type GestureResponderEvent, type PressableProps } from 'react-native';

import { movedTooFar, pointOf, type TapPoint } from '../lib/tapGuard';

/**
 * Pressable, das eine Bewegung nicht als Tippen wertet: Wer über einen Eintrag wischt, öffnet ihn nicht, auch wenn er
 * kein Wischen hat (Maria, 2026-12-30). Für jede Fläche, die einen Eintrag öffnet oder abhakt.
 */
export function Tap({ onPressIn, onPressOut, onPress, ...rest }: PressableProps) {
  const from = useRef<TapPoint>(null);
  const moved = useRef(false);
  return (
    <Pressable
      {...rest}
      onPressIn={(e: GestureResponderEvent) => {
        from.current = pointOf(e);
        moved.current = false;
        onPressIn?.(e);
      }}
      onPressOut={(e: GestureResponderEvent) => {
        moved.current = movedTooFar(from.current, pointOf(e));
        onPressOut?.(e);
      }}
      onPress={
        onPress &&
        ((e: GestureResponderEvent) => {
          if (moved.current) return;
          onPress(e);
        })
      }
    />
  );
}

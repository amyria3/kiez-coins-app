import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { themed, color, size } from '@kiezcoins/ui/theme/tokens';
import { Icon, type IconName } from './icons/Icon';

type IconButtonProps = {
  icon: IconName;
  /** Pflicht, z. B. „Gefällt mir“, „Zurück“ */
  accessibilityLabel: string;
  onPress?: () => void;
  /** Zustand „aktiv“ (z. B. geliked): Icon in color/accent/affection */
  active?: boolean;
  iconColor?: string;
  iconSize?: number;
  /** Geht noch nicht: matt wie ein inaktiver Button und nicht tippbar */
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function IconButton({ icon, accessibilityLabel, onPress, active, iconColor, iconSize, style, disabled }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={active === undefined && !disabled ? undefined : { selected: active, disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.base, pressed && styles.pressed, disabled && styles.disabled, style]}
    >
      <Icon name={icon} size={iconSize} color={iconColor ?? (active ? color.accent.affection : color.text.primary)} />
    </Pressable>
  );
}

const styles = themed(() => StyleSheet.create({
  base: {
    minWidth: size.touchTarget,
    minHeight: size.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  // Wie Button.disabled
  disabled: { opacity: 0.5 },
}));

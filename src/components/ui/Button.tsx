import { ActivityIndicator, Pressable, type PressableProps, StyleSheet, View, type ViewStyle } from 'react-native';
import { colors, layout, radius, space } from '@/theme/theme';
import { AppText } from './AppText';

export type ButtonVariant = 'primary' | 'secondary' | 'tertiary';

export type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  variant?: ButtonVariant;
  /** Shows a spinner, blocks repeat presses and announces busy state. */
  loading?: boolean;
  fullWidth?: boolean;
  style?: ViewStyle;
};

type InteractionState = { pressed: boolean; hovered?: boolean; focused?: boolean };

export function Button({
  label,
  variant = 'primary',
  loading = false,
  disabled = false,
  fullWidth = false,
  style,
  onPress,
  ...rest
}: ButtonProps) {
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      aria-busy={loading || undefined}
      disabled={inactive}
      onPress={inactive ? undefined : onPress}
      style={(state) => {
        const { pressed, hovered, focused } = state as InteractionState;
        const active = !inactive && (pressed || hovered);
        return [
          styles.base,
          fullWidth && styles.fullWidth,
          variant === 'primary' && [styles.primary, active && styles.primaryActive],
          variant === 'secondary' && [styles.secondary, active && styles.secondaryActive],
          variant === 'tertiary' && styles.tertiary,
          inactive && styles.inactive,
          focused && styles.focused,
          style,
        ];
      }}
      {...rest}
    >
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator
            size="small"
            color={variant === 'primary' ? colors.text.onBrand : colors.brand.primary}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
        ) : null}
        <AppText
          variant="button"
          tone={variant === 'primary' ? 'onBrand' : 'brand'}
          style={variant === 'tertiary' ? styles.tertiaryLabel : undefined}
        >
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: layout.minTouchTarget,
    minWidth: layout.minTouchTarget,
    borderRadius: radius.control,
    paddingHorizontal: space.xl,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  fullWidth: { alignSelf: 'stretch' },
  content: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  primary: { backgroundColor: colors.brand.primary, borderColor: colors.brand.primary },
  primaryActive: { backgroundColor: colors.brand.deep, borderColor: colors.brand.deep },
  secondary: { backgroundColor: colors.surface.base, borderColor: colors.brand.primary },
  secondaryActive: { backgroundColor: colors.surface.blush },
  tertiary: { paddingHorizontal: space.sm, backgroundColor: 'transparent' },
  tertiaryLabel: { textDecorationLine: 'underline' },
  inactive: { opacity: 0.55 },
  focused: {
    outlineColor: colors.border.focus,
    outlineStyle: 'solid',
    outlineWidth: layout.focusRingWidth,
    outlineOffset: 2,
  } as ViewStyle,
});

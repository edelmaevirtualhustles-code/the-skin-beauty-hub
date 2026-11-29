import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { colors, layout, radius, space } from '@/theme/theme';
import { AppText } from './AppText';

export type Choice<T extends string> = { value: T; label: string; description?: string };

export type ChoiceListProps<T extends string> = {
  label: string;
  options: readonly Choice<T>[];
  value: T | null;
  onChange: (value: T) => void;
  error?: string | null;
};

type InteractionState = { pressed: boolean; hovered?: boolean; focused?: boolean };

/** A single-choice radio group with large touch targets. */
export function ChoiceList<T extends string>({ label, options, value, onChange, error }: ChoiceListProps<T>) {
  return (
    <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel={label} role="radiogroup">
      <AppText variant="label">{label}</AppText>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            // react-native-web does not map accessibilityState.checked, so set ARIA directly.
            role="radio"
            aria-checked={selected}
            accessibilityLabel={option.description ? `${option.label}. ${option.description}` : option.label}
            onPress={() => onChange(option.value)}
            style={(state) => {
              const { hovered, focused } = state as InteractionState;
              return [
                styles.option,
                selected && styles.optionSelected,
                hovered && !selected && styles.optionHover,
                focused && styles.focused,
              ];
            }}
          >
            <View style={[styles.radio, selected && styles.radioSelected]}>
              {selected ? <View style={styles.radioDot} /> : null}
            </View>
            <View style={styles.optionText}>
              <AppText variant="label" tone={selected ? 'brand' : 'default'}>
                {option.label}
              </AppText>
              {option.description ? <AppText variant="supporting">{option.description}</AppText> : null}
            </View>
          </Pressable>
        );
      })}
      {error ? (
        <AppText variant="supporting" tone="error" role="alert">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.sm, alignSelf: 'stretch' },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: layout.minTouchTarget + 8,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border.input,
    backgroundColor: colors.surface.base,
  },
  optionSelected: { borderColor: colors.brand.primary, borderWidth: 2, backgroundColor: colors.surface.blush },
  optionHover: { backgroundColor: colors.surface.alt },
  focused: {
    outlineColor: colors.border.focus,
    outlineStyle: 'solid',
    outlineWidth: layout.focusRingWidth,
    outlineOffset: 2,
  } as ViewStyle,
  radio: {
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.border.input,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: { borderColor: colors.brand.primary },
  radioDot: { width: 10, height: 10, borderRadius: radius.pill, backgroundColor: colors.brand.primary },
  optionText: { flex: 1, gap: 2 },
});

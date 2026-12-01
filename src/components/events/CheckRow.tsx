import Check from 'lucide-react-native/icons/check';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui';
import { colors, layout, radius, space } from '@/theme/theme';

/** A tick box with a label and an optional line underneath. */
export function CheckRow({ label, detail, checked, onToggle, disabled }: { label: string; detail?: string; checked: boolean; onToggle: () => void; disabled?: boolean }) {
  return (
    <Pressable
      role="checkbox"
      aria-checked={checked}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onToggle}
      style={styles.row}
    >
      <View style={[styles.box, checked && styles.boxOn]}>{checked ? <Check size={18} color={colors.text.onBrand} aria-hidden /> : null}</View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={checked && detail !== undefined ? styles.doneText : undefined}>{label}</AppText>
        {detail ? <AppText variant="supporting">{detail}</AppText> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md, alignItems: 'center', minHeight: layout.minTouchTarget },
  box: {
    width: 28,
    height: 28,
    borderRadius: radius.control,
    borderWidth: 2,
    borderColor: colors.border.input,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.brand.primary, borderColor: colors.brand.primary },
  doneText: { textDecorationLine: 'line-through' },
});

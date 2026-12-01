import { StyleSheet, View } from 'react-native';
import { colors, radius, space } from '@/theme/theme';
import { AppText } from './AppText';

export type StepIndicatorProps = { current: number; total: number; title: string };

export function StepIndicator({ current, total, title }: StepIndicatorProps) {
  const pct = Math.round((current / total) * 100);
  return (
    <View style={styles.wrapper}>
      <AppText variant="overline">
        Step {current} of {total}
      </AppText>
      <View
        style={styles.track}
        accessibilityRole="progressbar"
        accessibilityLabel={`${title}, step ${current} of ${total}`}
        accessibilityValue={{ min: 0, max: total, now: current }}
      >
        <View style={[styles.fill, { width: `${pct}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: space.sm, alignSelf: 'stretch' },
  track: { height: 4, borderRadius: radius.pill, backgroundColor: colors.border.soft, overflow: 'hidden' },
  fill: { height: 4, backgroundColor: colors.brand.primary, borderRadius: radius.pill },
});

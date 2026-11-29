import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { colors } from '@/theme/theme';
import { AppText } from './ui';

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <View style={styles.wrap} accessibilityLabel={label} accessibilityRole="progressbar" role="status">
      <ActivityIndicator color={colors.brand.primary} size="large" />
      <AppText variant="supporting" tone="muted">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: colors.surface.base },
});

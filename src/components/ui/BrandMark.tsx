import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/theme';
import { AppText } from './AppText';

/** Text wordmark used until the monogram artwork is approved. */
export function BrandMark() {
  return (
    <View style={styles.wrapper} accessibilityRole="header" aria-label="The Skin & Beauty Hub">
      <AppText variant="cardHeading" tone="brand">
        The Skin &amp; Beauty Hub
      </AppText>
      <AppText variant="supporting">Plan. Create. Implement. Grow.</AppText>
    </View>
  );
}

const styles = StyleSheet.create({ wrapper: { gap: space.xs } });

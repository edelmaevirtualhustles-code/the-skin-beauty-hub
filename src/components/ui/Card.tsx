import { StyleSheet, View, type ViewProps } from 'react-native';
import { colors, radius, space } from '@/theme/theme';

export type CardProps = ViewProps & {
  /** Blush cards are for secondary content. Muted text is not allowed on them. */
  tone?: 'white' | 'blush';
};

export function Card({ tone = 'white', style, ...rest }: CardProps) {
  return <View style={[styles.card, tone === 'blush' ? styles.blush : styles.white, style]} {...rest} />;
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, padding: space.xl, gap: space.md, alignSelf: 'stretch' },
  white: { backgroundColor: colors.surface.base, borderWidth: 1, borderColor: colors.border.soft },
  blush: { backgroundColor: colors.surface.blush },
});

import { Image, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useLogoUrl } from '@/lib/useLogoUrl';
import { colors, radius } from '@/theme/theme';

type Props = { name: string; path: string | null | undefined; size?: number; accent?: string };

/** The business's uploaded logo, or its initials when there is no logo yet. */
export function BusinessLogo({ name, path, size = 56, accent = colors.brand.primary }: Props) {
  const { client } = useAuth();
  const url = useLogoUrl(client, path);
  if (url) {
    return (
      <Image
        source={{ uri: url }}
        accessibilityLabel={`${name} logo`}
        alt={`${name} logo`}
        style={{ width: size * 2, height: size, maxWidth: '100%' }}
        resizeMode="contain"
      />
    );
  }
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  return (
    <View
      style={[styles.mark, { width: size, height: size, backgroundColor: accent }]}
      accessibilityLabel={`${name} logo placeholder`}
      role="img"
    >
      <AppText variant="cardHeading" tone="onBrand">
        {initials || 'SB'}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
});

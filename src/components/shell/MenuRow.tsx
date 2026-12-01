import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { Link } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui';
import type { NavIcon as NavIconName } from '@/lib/nav';
import { colors, layout, radius, space } from '@/theme/theme';
import { LinkPressable } from './LinkPressable';
import { NavIcon } from './NavIcon';

/** A full-width menu row for the Create and More pages: icon, title, one line of help. */
export function MenuRow({ href, icon, title, description }: { href: string; icon: NavIconName; title: string; description: string }) {
  return (
    <Link href={href as never} asChild>
      <LinkPressable styleFor={({ hovered, pressed }) => [styles.row, (hovered || pressed) && styles.rowActive]}>
        <View style={styles.icon}>
          <NavIcon name={icon} color={colors.brand.primary} size={22} />
        </View>
        <View style={styles.text}>
          <AppText variant="cardHeading">{title}</AppText>
          <AppText variant="supporting">{description}</AppText>
        </View>
        <ChevronRight color={colors.brand.primary} size={20} aria-hidden accessibilityElementsHidden importantForAccessibility="no" />
      </LinkPressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    minHeight: layout.minTouchTarget + 16,
    padding: space.lg,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border.soft,
    backgroundColor: colors.surface.base,
  },
  rowActive: { backgroundColor: colors.surface.blush },
  icon: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.surface.blush,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
});

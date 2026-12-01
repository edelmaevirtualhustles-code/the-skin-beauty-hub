import { Link, usePathname } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui';
import { TABS, tabFor } from '@/lib/nav';
import { colors, radius, space } from '@/theme/theme';
import { LinkPressable } from './LinkPressable';
import { NavIcon } from './NavIcon';

/** Five bottom tabs for phones and tablets, as in the prototype. */
export function TabBar() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const current = tabFor(pathname);
  return (
    <View
      style={[styles.bar, { paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}
      role="navigation"
      aria-label="Main"
    >
      {TABS.map((t) => {
        const active = t.id === current;
        return (
          <Link key={t.id} href={t.href as never} asChild>
            <LinkPressable aria-current={active ? 'page' : undefined} styleFor={() => styles.tab}>
              <View style={[styles.iconWrap, active && styles.iconWrapActive]}>
                <NavIcon name={t.icon} size={22} color={active ? colors.brand.primary : colors.text.primary} />
              </View>
              <AppText variant="supporting" style={[styles.label, active && styles.labelActive]}>
                {t.label}
              </AppText>
            </LinkPressable>
          </Link>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.surface.base,
    borderTopWidth: 1,
    borderTopColor: colors.border.soft,
  },
  tab: { flex: 1, minHeight: 60, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: space.xs },
  iconWrap: { width: 48, height: 28, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  iconWrapActive: { backgroundColor: colors.surface.blush },
  label: { fontWeight: '500', color: colors.text.primary },
  labelActive: { color: colors.brand.primary },
});

import { Link, usePathname } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { isActive, NAV_FOOTER, NAV_GROUPS, type NavItem } from '@/lib/nav';
import { colors, radius, space } from '@/theme/theme';
import { LinkPressable } from './LinkPressable';
import { NavIcon } from './NavIcon';

// react-native-web turns dataSet into data-on-brand, which switches the focus ring to white.
const ON_BRAND = { dataSet: { onBrand: 'true' } } as object;

function SidebarLink({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <Link href={item.href as never} asChild>
      <LinkPressable
        aria-current={active ? 'page' : undefined}
        styleFor={({ hovered, pressed }) => [styles.item, active ? styles.itemActive : (hovered || pressed) && styles.itemHover]}
      >
        <NavIcon name={item.icon} color={active ? colors.brand.primary : colors.text.onBrand} />
        <AppText variant="body" style={[styles.itemText, active && styles.itemTextActive]}>
          {item.label}
        </AppText>
      </LinkPressable>
    </Link>
  );
}

/** Deep Burgundy sidebar for desktop, as in the prototype. */
export function Sidebar() {
  const pathname = usePathname();
  const { activeBusiness } = useAuth();
  const name = activeBusiness?.name ?? '';
  const mode = activeBusiness?.workspace_mode === 'team' ? 'Team mode' : activeBusiness ? 'Solo mode' : undefined;
  return (
    <View style={styles.sidebar} role="navigation" aria-label="Main" {...ON_BRAND}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.brand}>
          <AppText variant="cardHeading" tone="onBrand">
            {'The Skin & Beauty Hub'}
          </AppText>
        </View>
        {NAV_GROUPS.map((g) => (
          <View key={g.group} style={styles.group}>
            <AppText variant="overline" tone="onBrand" style={styles.groupLabel}>
              {g.group}
            </AppText>
            {g.items.map((item) => (
              <SidebarLink key={item.href} item={item} active={isActive(item.href, pathname)} />
            ))}
          </View>
        ))}
        <View style={styles.foot}>
          {NAV_FOOTER.map((item) => (
            <SidebarLink key={item.href} item={item} active={isActive(item.href, pathname)} />
          ))}
          <View style={styles.account}>
            <View style={styles.avatar} aria-hidden>
              <AppText variant="label" style={styles.avatarText}>
                {name.trim().charAt(0).toUpperCase() || 'S'}
              </AppText>
            </View>
            <View style={styles.accountText}>
              <AppText variant="label" tone="onBrand">
                {name}
              </AppText>
              {mode ? (
                <AppText variant="supporting" tone="onBrand">
                  {mode}
                </AppText>
              ) : null}
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: { width: 264, backgroundColor: colors.brand.deep, flexShrink: 0 },
  scroll: { flexGrow: 1, paddingVertical: space.xl, paddingHorizontal: space.md, gap: space.xs },
  brand: { paddingHorizontal: space.sm, paddingBottom: space.lg },
  group: { gap: space.xs },
  groupLabel: { paddingHorizontal: space.md, paddingTop: space.md, paddingBottom: space.xs },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.control,
  },
  itemHover: { backgroundColor: 'rgba(255,255,255,0.12)' },
  itemActive: { backgroundColor: colors.surface.base, borderRadius: radius.pill },
  itemText: { color: colors.text.onBrand, fontWeight: '500', flexShrink: 1 },
  itemTextActive: { color: colors.brand.primary },
  foot: {
    marginTop: 'auto',
    paddingTop: space.lg,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.18)',
    gap: space.xs,
  },
  account: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surface.base,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.brand.primary },
  accountText: { flexShrink: 1 },
});

import { StyleSheet, View } from 'react-native';
// Per-icon imports keep the bundle small (the package barrel pulls in every icon).
import CircleAlert from 'lucide-react-native/icons/circle-alert';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import Info from 'lucide-react-native/icons/info';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import { colors, radius, space } from '@/theme/theme';
import { AppText } from './AppText';

export type NoticeTone = 'error' | 'success' | 'warning' | 'info';

const toneConfig = {
  error: { Icon: CircleAlert, color: colors.semantic.error, title: 'Something went wrong' },
  success: { Icon: CircleCheck, color: colors.semantic.success, title: 'Done' },
  warning: { Icon: TriangleAlert, color: colors.semantic.warning, title: 'Please check' },
  info: { Icon: Info, color: colors.brand.primary, title: 'Note' },
} as const;

export type NoticeProps = {
  tone: NoticeTone;
  message: string;
  title?: string;
};

/** A message that pairs colour with an icon and text, and is announced to screen readers. */
export function Notice({ tone, message, title }: NoticeProps) {
  const { Icon, color, title: defaultTitle } = toneConfig[tone];
  return (
    <View
      style={[styles.box, { borderLeftColor: color }]}
      accessibilityRole={tone === 'error' ? 'alert' : 'summary'}
      accessibilityLiveRegion={tone === 'error' ? 'assertive' : 'polite'}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      <Icon size={20} strokeWidth={1.5} color={color} aria-hidden />
      <View style={styles.text}>
        <AppText variant="label" style={{ color }}>
          {title ?? defaultTitle}
        </AppText>
        <AppText variant="supporting">{message}</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'flex-start',
    backgroundColor: colors.surface.blush,
    borderRadius: radius.control,
    borderLeftWidth: 4,
    padding: space.lg,
    alignSelf: 'stretch',
  },
  text: { flex: 1, gap: space.xs },
});

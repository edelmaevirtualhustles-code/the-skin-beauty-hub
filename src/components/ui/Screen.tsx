import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useShell } from '@/components/shell/ShellContext';
import { usePageTitle } from '@/lib/usePageTitle';
import { colors, layout, space } from '@/theme/theme';

export type ScreenProps = {
  children: ReactNode;
  /** Narrow column for forms and onboarding. */
  width?: 'form' | 'content';
  /** Browser tab title on web. */
  title?: string;
};

/** Page container: white background, safe areas, responsive gutters, no horizontal scroll. */
export function Screen({ children, width = 'form', title }: ScreenProps) {
  usePageTitle(title);
  const { tabBar } = useShell();
  const { width: windowWidth } = useWindowDimensions();
  const gutter = windowWidth >= layout.desktopBreakpoint ? layout.gutterDesktop : layout.gutterMobile;
  const maxWidth = width === 'form' ? layout.maxFormWidth : 960;
  return (
    <SafeAreaView style={styles.safe} edges={tabBar ? ['top', 'left', 'right'] : undefined}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingHorizontal: gutter }]}
          keyboardShouldPersistTaps="handled"
        >
          <View role="main" nativeID="main" style={[styles.column, { maxWidth }]}>
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface.base },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, paddingVertical: space.xxxl, alignItems: 'center' },
  column: { width: '100%', gap: space.xl },
});

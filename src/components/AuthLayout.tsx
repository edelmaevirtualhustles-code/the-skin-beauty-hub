import type { ReactNode } from 'react';
import { View } from 'react-native';
import { space } from '@/theme/theme';
import { AppText, BrandMark, Screen } from './ui';

export function AuthLayout({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <Screen title={title}>
      <BrandMark />
      <View style={{ gap: space.sm }}>
        <AppText variant="pageHeading">{title}</AppText>
        {intro ? <AppText>{intro}</AppText> : null}
      </View>
      {children}
    </Screen>
  );
}

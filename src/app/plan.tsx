import { Link } from 'expo-router';
import { View } from 'react-native';
import { PricingPromise } from '@/components/PricingPromise';
import { AppText, Button, Notice, Screen } from '@/components/ui';
import { space } from '@/theme/theme';

export default function Plan() {
  return (
    <Screen title="Your plan" width="form">
      <Link href="/home" asChild>
        <Button variant="tertiary" label="Back to home" />
      </Link>
      <View style={{ gap: space.sm }}>
        <AppText variant="overline">Settings</AppText>
        <AppText variant="pageHeading">Your plan and pricing</AppText>
        <AppText>One clear price for the whole hub. Nothing extra to unlock.</AppText>
      </View>
      <PricingPromise />
      <Notice
        tone="info"
        message="Online billing isn’t switched on yet. When it is, you’ll change your plan or cancel here in one step, with no call or email needed."
      />
    </Screen>
  );
}

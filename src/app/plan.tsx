import { Link } from 'expo-router';
import { Linking, View } from 'react-native';
import { PricingPromise } from '@/components/PricingPromise';
import { AppText, Button, Card, Notice, Screen } from '@/components/ui';
import { SUPPORT } from '@/lib/plans';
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
      <Card tone="blush">
        <AppText variant="cardHeading">Help and support</AppText>
        <AppText>{SUPPORT.replyTime} Email us any time at {SUPPORT.email}.</AppText>
        <Button
          variant="secondary"
          label="Email support"
          onPress={() => Linking.openURL(`mailto:${SUPPORT.email}?subject=${encodeURIComponent('Help with The Skin & Beauty Hub')}`)}
        />
      </Card>
    </Screen>
  );
}

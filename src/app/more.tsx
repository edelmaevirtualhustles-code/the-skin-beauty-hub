import { View } from 'react-native';
import { MenuRow } from '@/components/shell/MenuRow';
import { AppText, Button, Card, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme/theme';

/** The More tab on phones: everything that is not one of the four main tabs. */
export default function More() {
  const { session, signOut } = useAuth();
  return (
    <Screen title="More" width="content">
      <View style={{ gap: space.sm }}>
        <AppText variant="overline">More</AppText>
        <AppText variant="pageHeading">Everything else</AppText>
      </View>
      <View style={{ gap: space.md }}>
        <AppText variant="sectionHeading">Plan</AppText>
        <MenuRow href="/events" icon="events" title="Events & Community" description="One event each quarter, with the whole campaign written" />
        <AppText variant="sectionHeading">Create</AppText>
        <MenuRow href="/designs" icon="designs" title="Branded Designs" description="Post and story designs with your logo, colours and offer" />
        <MenuRow href="/carousels" icon="carousels" title="Carousel Editor" description="Swipe posts that teach, written and laid out for you" />
        <MenuRow href="/instagram" icon="instagram" title="Instagram Tools" description="Reel scripts, captions and hook scores in your voice" />
        <AppText variant="sectionHeading">Your business</AppText>
        <MenuRow href="/invoices" icon="invoices" title="Invoices" description="Send invoices and record what you spend" />
        <MenuRow href="/settings" icon="settings" title="Settings" description="Logo, colours, fonts and tax details" />
        <MenuRow href="/plan" icon="plan" title="Your Plan and Help" description="Your price, and how to reach support" />
      </View>
      <Card tone="blush">
        <AppText variant="cardHeading">Signed in</AppText>
        <AppText variant="supporting">{session?.user.email}</AppText>
        <Button label="Sign out" variant="secondary" onPress={signOut} />
      </Card>
    </Screen>
  );
}

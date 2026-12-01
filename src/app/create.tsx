import { View } from 'react-native';
import { MenuRow } from '@/components/shell/MenuRow';
import { AppText, Screen } from '@/components/ui';
import { space } from '@/theme/theme';

/** The Create tab on phones: every content tool in one place. */
export default function Create() {
  return (
    <Screen title="Create" width="content">
      <View style={{ gap: space.sm }}>
        <AppText variant="overline">Create</AppText>
        <AppText variant="pageHeading">Make something to post</AppText>
        <AppText>Designs, carousels and Instagram posts in your brand and your voice.</AppText>
      </View>
      <View style={{ gap: space.md }}>
        <MenuRow href="/designs" icon="designs" title="Branded Designs" description="Post and story designs with your logo, colours and offer" />
        <MenuRow href="/carousels" icon="carousels" title="Carousel Editor" description="Swipe posts that teach, written and laid out for you" />
        <MenuRow href="/instagram" icon="instagram" title="Instagram Tools" description="Reel scripts, captions and hook scores in your voice" />
      </View>
    </Screen>
  );
}

import { useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, Card, Notice, TextField } from '@/components/ui';
import { defaultCampaignName, trackedBookingLink } from '@/lib/growth';
import { copyOrShare } from '@/lib/share';
import { space } from '@/theme/theme';

/** A booking link tagged with the campaign name, so bookings can be traced back to it. */
export function TrackedLink({ bookingLink }: { bookingLink: string | null }) {
  const [campaign, setCampaign] = useState(defaultCampaignName());
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const link = bookingLink ? trackedBookingLink(bookingLink, campaign || 'campaign') : null;

  async function copy() {
    if (!link) return;
    setNotice(null);
    try {
      const r = await copyOrShare(link, 'Booking link');
      if (r === 'copied') setNotice({ tone: 'success', message: 'Link copied. Paste it into your post, bio or email.' });
    } catch {
      setNotice({ tone: 'error', message: 'We could not copy the link on this device. Select it and copy it instead.' });
    }
  }

  return (
    <Card tone="white">
      <AppText variant="sectionHeading" tone="brand">Your trackable booking link</AppText>
      {!bookingLink ? (
        <AppText>Add your booking link in your business profile to get a link that shows which campaign each booking came from.</AppText>
      ) : (
        <View style={{ gap: space.md }}>
          <AppText>Use this link in this campaign’s posts, emails and texts. Your booking system and analytics can then show which bookings it brought.</AppText>
          <TextField label="Campaign name" value={campaign} onChangeText={setCampaign} />
          {link ? (
            <AppText selectable accessibilityLabel={`Trackable link: ${link}`} style={{ wordBreak: 'break-all' } as object}>
              {link}
            </AppText>
          ) : (
            <Notice tone="warning" message="Your booking link doesn’t look like a web address. Check it in your business profile." />
          )}
          {link ? <Button variant="secondary" label="Copy link" onPress={copy} /> : null}
          {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}
        </View>
      )}
    </Card>
  );
}

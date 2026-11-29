import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, Card, Notice, TextField } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { type BookingSummary, defaultCampaignName, fetchBookingSummary, recordBookings, validateCheckin } from '@/lib/growth';
import { space } from '@/theme/theme';

/** The Home headline: bookings from campaigns this month, with a one-tap check-in. */
export function BookingsCard() {
  const { client, activeBusiness } = useAuth();
  const business = activeBusiness!;
  const canRecord = business.role === 'owner' || business.role === 'front_of_house';
  const [summary, setSummary] = useState<BookingSummary | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [campaign, setCampaign] = useState(defaultCampaignName());
  const [count, setCount] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<'one' | 'many' | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const load = useCallback(() => {
    return fetchBookingSummary(client, business.id)
      .then((s) => {
        setSummary(s);
        setLoadError(false);
      })
      .catch(() => setLoadError(true));
  }, [client, business.id]);

  useEffect(() => {
    let live = true;
    fetchBookingSummary(client, business.id)
      .then((s) => live && setSummary(s))
      .catch(() => live && setLoadError(true));
    return () => {
      live = false;
    };
  }, [client, business.id]);

  async function save(kind: 'one' | 'many') {
    const value = kind === 'one' ? '1' : count;
    const e = validateCheckin(campaign, value);
    setErrors(e);
    setNotice(null);
    if (Object.keys(e).length) return;
    setSaving(kind);
    try {
      const n = Number(value);
      await recordBookings(client, business.id, campaign, n);
      setCount('');
      setNotice({ tone: 'success', message: `Added ${n} ${n === 1 ? 'booking' : 'bookings'} from ${campaign.trim()}.` });
      await load();
    } catch {
      setNotice({ tone: 'error', message: 'We could not save that. Check your connection and try again.' });
    } finally {
      setSaving(null);
    }
  }

  const thisMonth = summary?.thisMonth ?? 0;
  return (
    <Card tone="white">
      <AppText variant="overline">This month</AppText>
      <View style={{ gap: space.xs }}>
        <AppText variant="pageHeading" accessibilityLabel={`${thisMonth} bookings from campaigns this month`}>
          {summary ? String(thisMonth) : '–'}
        </AppText>
        <AppText variant="cardHeading">Bookings from campaigns</AppText>
        {summary ? (
          <AppText variant="supporting">
            Last month: {summary.lastMonth}
            {summary.byCampaign[0] ? `. Top campaign this month: ${summary.byCampaign[0].campaign} (${summary.byCampaign[0].bookings})` : ''}
          </AppText>
        ) : null}
      </View>
      {loadError ? (
        <View style={{ gap: space.sm }}>
          <Notice tone="error" message="We could not load your bookings. Check your connection and try again." />
          <Button variant="secondary" label="Try again" onPress={load} />
        </View>
      ) : null}
      {canRecord ? (
        <View style={{ gap: space.md }}>
          <AppText>Did a campaign bring someone in? Record it here so you can see what works.</AppText>
          <TextField label="Campaign" value={campaign} onChangeText={setCampaign} error={errors.campaign} />
          <Button label="Add 1 booking" loading={saving === 'one'} disabled={saving !== null} onPress={() => save('one')} />
          <TextField
            label="Or add several bookings"
            value={count}
            onChangeText={setCount}
            keyboardType="number-pad"
            error={errors.bookings}
          />
          <Button variant="secondary" label="Add bookings" loading={saving === 'many'} disabled={saving !== null} onPress={() => save('many')} />
          {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}
        </View>
      ) : null}
    </Card>
  );
}

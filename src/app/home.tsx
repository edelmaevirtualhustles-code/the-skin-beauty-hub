import { Link } from 'expo-router';
import { View } from 'react-native';
import { BusinessLogo } from '@/components/BusinessLogo';
import { BookingsCard } from '@/components/home/BookingsCard';
import { TrackedLink } from '@/components/home/TrackedLink';
import { WeeklyActions } from '@/components/home/WeeklyActions';
import { Loading } from '@/components/Loading';
import { AppText, Button, Card, Notice, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatMoney } from '@/lib/invoices';
import { BUSINESS_TYPES, countryName, WORKSPACE_MODES } from '@/lib/onboarding';
import { useProfile } from '@/lib/useProfile';
import { space } from '@/theme/theme';

export default function Home() {
  const { activeBusiness, session, signOut } = useAuth();
  const { profile, state, retry } = useProfile();
  if (!activeBusiness) return <Loading />;

  const typeLabel = BUSINESS_TYPES.find((t) => t.value === activeBusiness.business_type)?.label;
  const modeLabel = WORKSPACE_MODES.find((m) => m.value === activeBusiness.workspace_mode)?.label;

  return (
    <Screen title="Home" width="content">
      <BusinessLogo name={activeBusiness.name} path={activeBusiness.logo_path} />
      <View style={{ gap: space.sm }}>
        <AppText variant="overline">Home</AppText>
        <AppText variant="pageHeading">Welcome, {activeBusiness.name}</AppText>
        <AppText>Here’s what your marketing brought in, and the three things to do this week.</AppText>
      </View>

      <BookingsCard />
      <WeeklyActions />

      <Card tone="blush">
        <AppText variant="sectionHeading">Branded post designs</AppText>
        <AppText>Post and story designs with your logo, colours, fonts and offer, ready to post or edit in Canva.</AppText>
        <Link href="/designs" asChild>
          <Button label="Create branded designs" />
        </Link>
      </Card>

      <Card>
        <AppText variant="sectionHeading" tone="brand">Events & Community</AppText>
        <AppText>Plan one event each quarter. We write the whole campaign, from the first announcement to the thank-you message.</AppText>
        <Link href="/events" asChild>
          <Button variant="secondary" label="Plan your events" />
        </Link>
      </Card>

      <Card>
        <AppText variant="sectionHeading" tone="brand">Instagram</AppText>
        <AppText>Carousels in your brand, reel scripts, captions and hook scores, all in your own voice. We write, you post.</AppText>
        <Link href="/carousels" asChild>
          <Button variant="secondary" label="Make a carousel" />
        </Link>
        <Link href="/instagram" asChild>
          <Button variant="tertiary" label="Open Instagram tools" />
        </Link>
      </Card>

      {state === 'loading' ? <Loading label="Loading your profile" /> : null}
      {state === 'error' ? (
        <View style={{ gap: space.md }}>
          <Notice tone="error" message="We could not load your profile. Check your connection and try again." />
          <Button label="Try again" variant="secondary" onPress={retry} />
        </View>
      ) : null}

      {state === 'ready' && profile ? (
        <>
          <TrackedLink bookingLink={profile.booking_link} />
          <Card>
            <AppText variant="sectionHeading" tone="brand">
              Your business profile
            </AppText>
            <AppText variant="supporting">Every campaign and design is written from these details, so it sounds like you.</AppText>
            <View style={{ gap: space.xs }}>
              <AppText variant="label">Country</AppText>
              <AppText>{countryName(activeBusiness.country)}</AppText>
            </View>
            <View style={{ gap: space.xs }}>
              <AppText variant="label">Business type</AppText>
              <AppText>{typeLabel}</AppText>
            </View>
            <View style={{ gap: space.xs }}>
              <AppText variant="label">How you work</AppText>
              <AppText>{modeLabel}</AppText>
            </View>
            <View style={{ gap: space.xs }}>
              <AppText variant="label">Services</AppText>
              {profile.services.map((s, i) => (
                <AppText key={`${s.name}-${i}`}>
                  {s.name}: {formatMoney(s.price, profile.currency)}
                </AppText>
              ))}
            </View>
            {profile.booking_link ? (
              <View style={{ gap: space.xs }}>
                <AppText variant="label">Booking link</AppText>
                <AppText selectable>{profile.booking_link}</AppText>
              </View>
            ) : null}
            <View style={{ gap: space.xs }}>
              <AppText variant="label">Brand voice</AppText>
              <AppText>{profile.brand_voice.join(', ')}</AppText>
            </View>
          </Card>
        </>
      ) : null}

      <View style={{ gap: space.md }} role="navigation" accessibilityLabel="More">
        <AppText variant="sectionHeading">More</AppText>
        <Link href="/settings" asChild>
          <Button variant="secondary" label="Brand settings: logo, fonts and tax" />
        </Link>
        <Link href="/plan" asChild>
          <Button variant="secondary" label="Plan, pricing and help" />
        </Link>
        <Link href="/invoices" asChild>
          <Button variant="secondary" label="Invoices and purchases" />
        </Link>
      </View>

      <Card tone="blush">
        <AppText variant="cardHeading">Signed in</AppText>
        <AppText variant="supporting">{session?.user.email}</AppText>
        <Button label="Sign out" variant="secondary" onPress={signOut} />
      </Card>
    </Screen>
  );
}

import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { BusinessLogo } from '@/components/BusinessLogo';
import { Loading } from '@/components/Loading';
import { AppText, BrandMark, Button, Card, Notice, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { BUSINESS_TYPES, type BusinessProfile, countryName, fetchProfile, WORKSPACE_MODES } from '@/lib/onboarding';
import { space } from '@/theme/theme';

function formatPrice(price: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(price);
  } catch {
    return `${currency} ${price.toFixed(2)}`;
  }
}

export default function Home() {
  const { client, activeBusiness, session, signOut } = useAuth();
  const [profile, setProfile] = useState<BusinessProfile | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!activeBusiness) return;
    let live = true;
    fetchProfile(client, activeBusiness.id)
      .then((p) => {
        if (!live) return;
        setProfile(p);
        setState('ready');
      })
      .catch(() => live && setState('error'));
    return () => {
      live = false;
    };
  }, [client, activeBusiness, attempt]);

  if (!activeBusiness) return <Loading />;

  const typeLabel = BUSINESS_TYPES.find((t) => t.value === activeBusiness.business_type)?.label;
  const modeLabel = WORKSPACE_MODES.find((m) => m.value === activeBusiness.workspace_mode)?.label;

  return (
    <Screen title="Home" width="content">
      <BrandMark />
      <BusinessLogo name={activeBusiness.name} path={activeBusiness.logo_path} />
      <View style={{ gap: space.sm }}>
        <AppText variant="overline">Home</AppText>
        <AppText variant="pageHeading">Welcome, {activeBusiness.name}</AppText>
        <AppText>Your business profile is set up. It fills in every campaign you create.</AppText>
      </View>

      <View style={{ gap: space.md }}>
        <Link href="/invoices" asChild>
          <Button label="Invoices and purchases" />
        </Link>
        <Link href="/settings" asChild>
          <Button variant="secondary" label="Brand settings: logo, fonts and tax" />
        </Link>
      </View>

      {state === 'loading' ? <Loading label="Loading your profile" /> : null}
      {state === 'error' ? (
        <View style={{ gap: space.md }}>
          <Notice tone="error" message="We could not load your profile. Check your connection and try again." />
          <Button label="Try again" variant="secondary" onPress={() => {
              setState('loading');
              setAttempt((n) => n + 1);
            }} />
        </View>
      ) : null}

      {state === 'ready' && profile ? (
        <Card>
          <AppText variant="sectionHeading" tone="brand">
            Your business profile
          </AppText>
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
                {s.name}: {formatPrice(s.price, profile.currency)}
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
      ) : null}

      <Card tone="blush">
        <AppText variant="cardHeading">Signed in</AppText>
        <AppText variant="supporting">{session?.user.email}</AppText>
        <Button label="Sign out" variant="secondary" onPress={signOut} />
      </Card>
    </Screen>
  );
}

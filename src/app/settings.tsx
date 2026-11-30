import * as ImagePicker from 'expo-image-picker';
import { Link } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { BusinessLogo } from '@/components/BusinessLogo';
import { Loading } from '@/components/Loading';
import { AppText, Button, Card, ChoiceList, Notice, Screen, TextField } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { removeLogo, saveBrand, uploadLogo, validateBrand, validateLogo } from '@/lib/brand';
import type { BusinessProfile } from '@/lib/onboarding';
import { useProfile } from '@/lib/useProfile';
import { FontStyleProvider } from '@/theme/FontStyle';
import { FONT_STYLES, type FontStyle, space } from '@/theme/theme';

export default function Settings() {
  const { activeBusiness } = useAuth();
  const { profile, state, retry } = useProfile();
  if (!activeBusiness || state === 'loading') return <Loading label="Loading your brand settings" />;
  return (
    <Screen title="Brand settings" width="form">
      <Link href="/home" asChild>
        <Button variant="tertiary" label="Back to home" />
      </Link>
      <View style={{ gap: space.sm }}>
        <AppText variant="overline">Settings</AppText>
        <AppText variant="pageHeading">Brand settings</AppText>
        <AppText>Your logo, font style and tax details appear across the app and on every invoice.</AppText>
      </View>
      {state === 'error' || !profile ? (
        <View style={{ gap: space.md }}>
          <Notice tone="error" message="We could not load your brand settings. Check your connection and try again." />
          <Button label="Try again" variant="secondary" onPress={retry} />
        </View>
      ) : (
        <BrandForm profile={profile} />
      )}
    </Screen>
  );
}

function BrandForm({ profile }: { profile: BusinessProfile }) {
  const { client, activeBusiness, refreshBusinesses } = useAuth();
  const business = activeBusiness!;
  const isOwner = business.role === 'owner';
  const [fontStyle, setFontStyle] = useState<FontStyle>(profile.font_style ?? 'elegant');
  const [taxName, setTaxName] = useState(profile.tax_name);
  const [taxRate, setTaxRate] = useState(String(profile.tax_rate));
  const [address, setAddress] = useState(profile.address ?? '');
  const [businessNumber, setBusinessNumber] = useState(profile.business_number ?? '');
  const [injectables, setInjectables] = useState<'yes' | 'no'>(profile.offers_injectables ? 'yes' : 'no');
  const [weeklyEmail, setWeeklyEmail] = useState<'on' | 'off'>(profile.weekly_email === false ? 'off' : 'on');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoNotice, setLogoNotice] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  async function pickLogo() {
    setLogoNotice(null);
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9, allowsEditing: false });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const problem = validateLogo({ mimeType: asset.mimeType, size: asset.fileSize });
    if (problem) {
      setLogoNotice({ tone: 'error', message: problem });
      return;
    }
    setLogoBusy(true);
    try {
      // On web the picker gives a File; reading it directly avoids fetching a blob: URL, which the CSP blocks.
      const body = asset.file ?? (await (await fetch(asset.uri)).arrayBuffer());
      await uploadLogo(client, business.id, body, asset.mimeType!, business.logo_path);
      await refreshBusinesses();
      setLogoNotice({ tone: 'success', message: 'Your logo is saved. It now shows in the app and on your invoices.' });
    } catch {
      setLogoNotice({ tone: 'error', message: 'We could not upload that logo. Check your connection and try again.' });
    } finally {
      setLogoBusy(false);
    }
  }

  async function deleteLogo() {
    if (!business.logo_path) return;
    setLogoBusy(true);
    setLogoNotice(null);
    try {
      await removeLogo(client, business.id, business.logo_path);
      await refreshBusinesses();
      setLogoNotice({ tone: 'success', message: 'Your logo was removed.' });
    } catch {
      setLogoNotice({ tone: 'error', message: 'We could not remove the logo. Try again.' });
    } finally {
      setLogoBusy(false);
    }
  }

  async function save() {
    const e = validateBrand({ tax_name: taxName, tax_rate: taxRate, address, business_number: businessNumber });
    setErrors(e);
    setNotice(null);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      await saveBrand(client, business.id, {
        font_style: fontStyle,
        tax_name: taxName.trim(),
        tax_rate: Number(taxRate.trim()),
        address: address.trim() || null,
        business_number: businessNumber.trim() || null,
        weekly_email: weeklyEmail === 'on',
        offers_injectables: injectables === 'yes',
      });
      await refreshBusinesses();
      setNotice({ tone: 'success', message: 'Your brand settings are saved.' });
    } catch {
      setNotice({ tone: 'error', message: 'We could not save your settings. Check your connection and try again.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ gap: space.xl }}>
      {!isOwner ? <Notice tone="info" message="Only the business owner can change brand settings. You can view them here." /> : null}

      <Card>
        <AppText variant="sectionHeading" tone="brand">Logo</AppText>
        <BusinessLogo name={business.name} path={business.logo_path} size={64} />
        <AppText variant="supporting">PNG, JPG or WebP, up to 2 MB. A wide logo on a clear background looks best on invoices.</AppText>
        {logoNotice ? <Notice tone={logoNotice.tone} message={logoNotice.message} /> : null}
        {isOwner ? (
          <View style={{ gap: space.md }}>
            <Button label={business.logo_path ? 'Replace logo' : 'Upload logo'} loading={logoBusy} onPress={pickLogo} />
            {business.logo_path ? <Button variant="secondary" label="Remove logo" disabled={logoBusy} onPress={deleteLogo} /> : null}
          </View>
        ) : null}
      </Card>

      <Card>
        <AppText variant="sectionHeading" tone="brand">Font style</AppText>
        {isOwner ? (
          <ChoiceList label="Choose how your headings look" value={fontStyle} onChange={setFontStyle} options={FONT_STYLES} />
        ) : (
          <AppText>{FONT_STYLES.find((f) => f.value === fontStyle)?.label}</AppText>
        )}
        <FontStyleProvider value={fontStyle}>
          <Card tone="blush">
            <AppText variant="sectionHeading">Glow facial, $120</AppText>
            <AppText>Body text stays in Poppins Regular so it is easy to read.</AppText>
          </Card>
        </FontStyleProvider>
      </Card>

      <Card>
        <AppText variant="sectionHeading" tone="brand">Invoice details</AppText>
        <TextField label="Tax name" hint="For example GST or VAT" value={taxName} onChangeText={setTaxName} error={errors.tax_name} editable={isOwner} />
        <TextField label="Tax rate (%)" hint="Your prices include this tax. Use 0 if you are not registered." value={taxRate} onChangeText={setTaxRate} keyboardType="decimal-pad" error={errors.tax_rate} editable={isOwner} />
        <TextField label="Business address (optional)" value={address} onChangeText={setAddress} error={errors.address} multiline editable={isOwner} />
        <TextField label="Business number (optional)" hint="For example your ABN, NZBN or VAT number" value={businessNumber} onChangeText={setBusinessNumber} error={errors.business_number} editable={isOwner} />
      </Card>

      <Card>
        <AppText variant="sectionHeading" tone="brand">Treatments you offer</AppText>
        <AppText>Campaigns never promote injectable treatments. If you offer them, event campaigns focus on consultations, skin education and your other treatments.</AppText>
        {isOwner ? (
          <ChoiceList
            label="Do you offer injectable treatments?"
            value={injectables}
            onChange={setInjectables}
            options={[
              { value: 'no', label: 'No' },
              { value: 'yes', label: 'Yes' },
            ]}
          />
        ) : (
          <AppText variant="supporting">{injectables === 'yes' ? 'This business offers injectable treatments.' : 'This business does not offer injectable treatments.'}</AppText>
        )}
      </Card>

      <Card>
        <AppText variant="sectionHeading" tone="brand">Monday email</AppText>
        <AppText>Each Monday we email you this week’s 3 actions, last week’s bookings from your campaigns, and a message you can send to a client you haven’t seen in a while.</AppText>
        {isOwner ? (
          <ChoiceList
            label="Send me the Monday email"
            value={weeklyEmail}
            onChange={setWeeklyEmail}
            options={[
              { value: 'on', label: 'Yes, send it' },
              { value: 'off', label: 'No, switch it off' },
            ]}
          />
        ) : (
          <AppText variant="supporting">{weeklyEmail === 'on' ? 'The owner gets this email.' : 'The owner has switched this email off.'}</AppText>
        )}
      </Card>

      {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}
      {isOwner ? <Button label="Save brand settings" loading={saving} onPress={save} /> : null}
    </View>
  );
}

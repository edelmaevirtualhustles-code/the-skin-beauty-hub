import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { Loading } from '@/components/Loading';
import { AppText, Button, Card, ChoiceList, Notice, Screen, TextField } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { logoDataUrl } from '@/lib/brand';
import { canDownload, downloadPng, downloadSvg } from '@/lib/designExport';
import { type DesignInput, designFileName, layoutDesign, TEMPLATES, type TemplateId, toSvg } from '@/lib/designs';
import { ACCENTS, formatMoney } from '@/lib/invoices';
import type { BusinessProfile } from '@/lib/onboarding';
import { useProfile } from '@/lib/useProfile';
import { colors, FONT_STYLES, type FontStyle, layout, radius, space } from '@/theme/theme';

export default function Designs() {
  const { activeBusiness } = useAuth();
  const { profile, state, retry } = useProfile();
  if (!activeBusiness || state === 'loading') return <Loading label="Getting your designs ready" />;
  return (
    <Screen title="Branded designs" width="content">
      <Link href="/home" asChild>
        <Button variant="tertiary" label="Back to home" />
      </Link>
      <View style={{ gap: space.sm }}>
        <AppText variant="overline">Campaigns</AppText>
        <AppText variant="pageHeading">Branded post designs</AppText>
        <AppText>Choose a service and your offer. Every design uses your logo, colours and font style.</AppText>
      </View>
      {state === 'error' || !profile ? (
        <View style={{ gap: space.md }}>
          <Notice tone="error" message="We could not load your business details. Check your connection and try again." />
          <Button label="Try again" variant="secondary" onPress={retry} />
        </View>
      ) : (
        <DesignStudio profile={profile} />
      )}
    </Screen>
  );
}

function DesignStudio({ profile }: { profile: BusinessProfile }) {
  const { client, activeBusiness } = useAuth();
  const business = activeBusiness!;
  const { width: windowWidth } = useWindowDimensions();
  const [serviceIndex, setServiceIndex] = useState('0');
  const [offer, setOffer] = useState('');
  const [cta, setCta] = useState('Book your spot');
  const [accent, setAccent] = useState<string>(ACCENTS[0].value);
  const [fontStyle, setFontStyle] = useState<FontStyle>(business.font_style);
  const [showPrice, setShowPrice] = useState<'yes' | 'no'>('yes');
  const [logo, setLogo] = useState<{ path: string; url: string | null } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!business.logo_path) return;
    let live = true;
    const path = business.logo_path;
    logoDataUrl(client, path).then((url) => live && setLogo({ path, url }));
    return () => {
      live = false;
    };
  }, [client, business.logo_path]);

  const service = profile.services[Number(serviceIndex)] ?? profile.services[0];
  const logoReady = !business.logo_path || logo?.path === business.logo_path;
  const input: DesignInput = {
    businessName: business.name,
    headline: service?.name ?? business.name,
    price: showPrice === 'yes' && service ? formatMoney(service.price, profile.currency) : null,
    offer,
    cta: cta.trim() || 'Book now',
    accent,
    fontStyle,
    logo: logo?.path === business.logo_path ? logo.url : null,
  };
  const designs = TEMPLATES.map((t) => ({ t, d: layoutDesign(t.id, input) }));
  const previewWidth = Math.min(300, windowWidth - layout.gutterMobile * 2 - space.xl * 2);

  async function download(id: TemplateId, kind: 'png' | 'svg') {
    const item = designs.find((x) => x.t.id === id)!;
    setNotice(null);
    setBusy(`${id}-${kind}`);
    try {
      const name = designFileName(business.name, id, kind);
      if (kind === 'png') await downloadPng(item.d, name);
      else downloadSvg(toSvg(item.d), name);
      setNotice({ tone: 'success', message: `Downloaded ${name}.` });
    } catch {
      setNotice({ tone: 'error', message: 'We could not download that design. Try again.' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={{ gap: space.xl }}>
      <Card>
        <AppText variant="sectionHeading" tone="brand">Your offer</AppText>
        {profile.services.length ? (
          <ChoiceList
            label="Service"
            value={serviceIndex}
            onChange={setServiceIndex}
            options={profile.services.map((s, i) => ({ value: String(i), label: `${s.name}, ${formatMoney(s.price, profile.currency)}` }))}
          />
        ) : null}
        <ChoiceList label="Show the price" value={showPrice} onChange={setShowPrice} options={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]} />
        <TextField label="Offer line (optional)" hint="For example: Free LED add-on this December" value={offer} onChangeText={setOffer} maxLength={60} />
        <TextField label="Button text" value={cta} onChangeText={setCta} maxLength={24} />
        <ChoiceList label="Colour" value={accent} onChange={setAccent} options={ACCENTS.map((a) => ({ value: a.value, label: a.label }))} />
        <ChoiceList label="Font style" value={fontStyle} onChange={setFontStyle} options={FONT_STYLES} />
      </Card>

      <Card tone="blush">
        <AppText variant="cardHeading">Why this is yours</AppText>
        <AppText>
          Made from your service {service ? `${service.name} at ${formatMoney(service.price, profile.currency)}` : ''}, your{' '}
          {business.logo_path ? 'logo' : 'business name'}, your {FONT_STYLES.find((f) => f.value === fontStyle)?.label} font style
          {profile.brand_voice.length ? `, and your voice: ${profile.brand_voice.join(', ')}` : ''}.
        </AppText>
        {!business.logo_path ? (
          <Link href="/settings" asChild>
            <Button variant="secondary" label="Add your logo" />
          </Link>
        ) : null}
      </Card>

      {!canDownload ? <Notice tone="info" message="Open the web app to download these designs as PNG or SVG." /> : null}
      {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}
      {!logoReady ? <Loading label="Adding your logo" /> : null}

      <View style={styles.grid}>
        {designs.map(({ t, d }) => (
          <View key={t.id} style={[styles.item, { width: previewWidth }]}>
            <View
              style={[styles.frame, { width: previewWidth, height: (previewWidth * d.height) / d.width }]}
              role="img"
              accessibilityLabel={`${t.name}: ${input.headline}${input.price ? `, ${input.price}` : ''}${input.offer ? `, ${input.offer}` : ''}, ${input.cta}`}
            >
              <SvgXml xml={toSvg(d)} width="100%" height="100%" />
            </View>
            <AppText variant="label">{t.name}</AppText>
            <AppText variant="supporting">
              {t.kind}, {d.width} x {d.height}
            </AppText>
            {canDownload ? (
              <View style={styles.actions}>
                <Button
                  label="Download PNG"
                  accessibilityLabel={`Download PNG: ${t.name}`}
                  loading={busy === `${t.id}-png`}
                  disabled={!logoReady || busy !== null}
                  onPress={() => download(t.id, 'png')}
                />
                <Button
                  variant="secondary"
                  label="SVG for Canva"
                  accessibilityLabel={`Download SVG for Canva: ${t.name}`}
                  loading={busy === `${t.id}-svg`}
                  disabled={!logoReady || busy !== null}
                  onPress={() => download(t.id, 'svg')}
                />
              </View>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xl },
  item: { gap: space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  frame: { borderRadius: radius.card, overflow: 'hidden', borderWidth: 1, borderColor: colors.border.soft },
});

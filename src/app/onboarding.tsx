import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { AppText, BrandMark, Button, Card, ChoiceList, Notice, Screen, StepIndicator, TextField } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import {
  BUSINESS_TYPES,
  completeOnboarding,
  countryName,
  currencyFor,
  emptyDraft,
  MAX_SERVICES,
  ONBOARDING_STEPS,
  type OnboardingDraft,
  searchCountries,
  type StepErrors,
  validateStep,
  WORKSPACE_MODES,
} from '@/lib/onboarding';
import { space } from '@/theme/theme';

const STEP_INTRO = [
  'Tell us who you are. This appears in your campaigns.',
  'This helps us suggest the right campaigns for you.',
  'You can change this any time in Settings as your business grows.',
  'Add your main services. Prices fill in your offers automatically.',
  'Three words that describe how your business sounds. We use them to keep every caption on-brand.',
];

export default function Onboarding() {
  const { client, refreshBusinesses, signOut } = useAuth();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<OnboardingDraft>(emptyDraft);
  const [errors, setErrors] = useState<StepErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [countryQuery, setCountryQuery] = useState('');

  const update = (patch: Partial<OnboardingDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const last = step === ONBOARDING_STEPS.length - 1;

  const countryOptions = useMemo(() => {
    const results = searchCountries(countryQuery);
    if (draft.country && !results.some((r) => r.code === draft.country)) {
      results.unshift({ code: draft.country, name: countryName(draft.country) });
    }
    return results.map((r) => ({ value: r.code, label: r.name }));
  }, [countryQuery, draft.country]);

  async function next() {
    const e = validateStep(step, draft);
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    if (!last) {
      setStep((s) => s + 1);
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await completeOnboarding(client, draft);
      await refreshBusinesses();
      router.replace('/');
    } catch {
      setSaveError('We could not save your business. Check your connection and try again. Nothing you entered has been lost.');
    } finally {
      setSaving(false);
    }
  }

  function back() {
    setErrors({});
    setStep((s) => Math.max(0, s - 1));
  }

  const setService = (i: number, patch: Partial<OnboardingDraft['services'][number]>) =>
    update({ services: draft.services.map((s, idx) => (idx === i ? { ...s, ...patch } : s)) });

  return (
    <Screen title={`Set up your business: ${ONBOARDING_STEPS[step]}`}>
      <BrandMark />
      <StepIndicator current={step + 1} total={ONBOARDING_STEPS.length} title={ONBOARDING_STEPS[step] ?? ''} />
      <View style={{ gap: space.sm }}>
        <AppText variant="pageHeading">{ONBOARDING_STEPS[step]}</AppText>
        <AppText>{STEP_INTRO[step]}</AppText>
      </View>

      {step === 0 ? (
        <View style={{ gap: space.xl }}>
          <TextField
            label="Business name"
            value={draft.businessName}
            onChangeText={(v) => update({ businessName: v })}
            error={errors.businessName}
            autoComplete="organization"
            textContentType="organizationName"
            maxLength={120}
          />
          <View style={{ gap: space.md }}>
            <TextField
              label="Country"
              hint="Search for the country you trade in."
              value={countryQuery}
              onChangeText={setCountryQuery}
              autoCorrect={false}
            />
            <ChoiceList
              label={countryQuery.trim() ? 'Matching countries' : 'Popular countries'}
              options={countryOptions}
              value={draft.country}
              onChange={(code) => update({ country: code, currency: currencyFor(code) })}
              error={errors.country}
            />
            {countryQuery.trim() && countryOptions.length === 0 ? (
              <AppText variant="supporting">No countries match “{countryQuery.trim()}”.</AppText>
            ) : null}
          </View>
          {draft.country ? (
            <TextField
              label="Currency for your prices"
              hint="Three-letter code. We picked one from your country."
              value={draft.currency}
              onChangeText={(v) => update({ currency: v.toUpperCase().slice(0, 3) })}
              error={errors.currency}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={3}
            />
          ) : null}
        </View>
      ) : null}

      {step === 1 ? (
        <ChoiceList
          label="Which best describes your business?"
          options={BUSINESS_TYPES}
          value={draft.businessType}
          onChange={(v) => update({ businessType: v })}
          error={errors.businessType}
        />
      ) : null}
      {step === 1 ? (
        <ChoiceList
          label="Do you offer injectable treatments?"
          options={[
            { value: 'no', label: 'No' },
            { value: 'yes', label: 'Yes', description: 'Your campaigns will never promote injectables. We focus them on consultations, skin education and other treatments.' },
          ]}
          value={draft.offersInjectables === null ? null : draft.offersInjectables ? 'yes' : 'no'}
          onChange={(v) => update({ offersInjectables: v === 'yes' })}
          error={errors.offersInjectables}
        />
      ) : null}

      {step === 2 ? (
        <ChoiceList
          label="Do you work alone or with a team?"
          options={WORKSPACE_MODES}
          value={draft.workspaceMode}
          onChange={(v) => update({ workspaceMode: v })}
          error={errors.workspaceMode}
        />
      ) : null}

      {step === 3 ? (
        <View style={{ gap: space.xl }}>
          {errors.services ? <Notice tone="error" title="Add a service" message={errors.services} /> : null}
          {draft.services.map((s, i) => (
            <Card key={i} tone="blush">
              <AppText variant="cardHeading">Service {i + 1}</AppText>
              <TextField
                label="Service name"
                value={s.name}
                onChangeText={(v) => setService(i, { name: v })}
                error={errors[`service.${i}.name`]}
                maxLength={80}
              />
              <TextField
                label={`Price (${draft.currency})`}
                value={s.price}
                onChangeText={(v) => setService(i, { price: v })}
                error={errors[`service.${i}.price`]}
                keyboardType="decimal-pad"
                inputMode="decimal"
              />
              {draft.services.length > 1 ? (
                <Button
                  label={`Remove service ${i + 1}`}
                  variant="tertiary"
                  onPress={() => update({ services: draft.services.filter((_, idx) => idx !== i) })}
                />
              ) : null}
            </Card>
          ))}
          {draft.services.length < MAX_SERVICES ? (
            <Button
              label="Add another service"
              variant="secondary"
              onPress={() => update({ services: [...draft.services, { name: '', price: '' }] })}
            />
          ) : (
            <AppText variant="supporting">You can add up to {MAX_SERVICES} services now, and more later.</AppText>
          )}
          <TextField
            label="Online booking link (optional)"
            hint="Where clients book with you, like your Fresha or Timely page."
            value={draft.bookingLink}
            onChangeText={(v) => update({ bookingLink: v })}
            error={errors.bookingLink}
            keyboardType="url"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="url"
          />
        </View>
      ) : null}

      {step === 4 ? (
        <View style={{ gap: space.xl }}>
          <View style={{ gap: space.lg }}>
            {draft.voiceWords.map((w, i) => (
              <TextField
                key={i}
                label={`Word ${i + 1}`}
                value={w}
                onChangeText={(v) => {
                  const words = [...draft.voiceWords] as OnboardingDraft['voiceWords'];
                  words[i] = v;
                  update({ voiceWords: words });
                }}
                error={errors[`voice.${i}`]}
                placeholder={['Warm', 'Expert', 'Calm'][i]}
                autoCapitalize="none"
                maxLength={24}
              />
            ))}
          </View>
          <TextField
            label="A post that sounds like you (optional)"
            hint="Paste a caption you've written before. It helps match your tone."
            value={draft.samplePost}
            onChangeText={(v) => update({ samplePost: v })}
            error={errors.samplePost}
            multiline
            maxLength={2200}
          />
        </View>
      ) : null}

      {saveError ? <Notice tone="error" title="Not saved yet" message={saveError} /> : null}

      <View style={{ gap: space.md }}>
        <Button label={last ? 'Finish setup' : 'Continue'} onPress={next} loading={saving} fullWidth />
        {step > 0 ? <Button label="Back" variant="secondary" onPress={back} disabled={saving} fullWidth /> : null}
        <Button label="Sign out" variant="tertiary" onPress={signOut} disabled={saving} />
      </View>
    </Screen>
  );
}

import { ALL_COUNTRIES } from './countries.data';
import type { SupabaseClient } from '@supabase/supabase-js';
import { normaliseUrl, parsePrice } from './validation';

export const BUSINESS_TYPES = [
  { value: 'clinic', label: 'Clinic', description: 'A skin or aesthetics clinic with treatment rooms' },
  { value: 'salon', label: 'Salon', description: 'A beauty salon or day spa' },
  { value: 'solo_therapist', label: 'Solo therapist', description: 'You run your own room or studio' },
  { value: 'mobile', label: 'Mobile', description: 'You travel to your clients' },
  { value: 'skincare_retail', label: 'Skincare retail', description: 'You mainly sell skincare products' },
] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number]['value'];

export const WORKSPACE_MODES = [
  { value: 'solo', label: 'I work alone', description: 'A simple personal planner and checklist' },
  { value: 'team', label: 'I work with a team', description: 'Assign tasks, approvals and team workspaces' },
] as const;
export type WorkspaceMode = (typeof WORKSPACE_MODES)[number]['value'];

/** Launch countries are listed first in the country picker. */
export const PRIORITY_COUNTRIES = ['AU', 'GB', 'US', 'CA', 'NZ', 'IE'] as const;

const CURRENCY_BY_COUNTRY: Record<string, string> = {
  AU: 'AUD', GB: 'GBP', US: 'USD', CA: 'CAD', NZ: 'NZD', IE: 'EUR', ZA: 'ZAR', AE: 'AED',
  SG: 'SGD', HK: 'HKD', IN: 'INR', JP: 'JPY', KR: 'KRW', MY: 'MYR', PH: 'PHP', TH: 'THB',
  CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN', MX: 'MXN', BR: 'BRL', SA: 'SAR',
  QA: 'QAR', NG: 'NGN', KE: 'KES', IL: 'ILS', TR: 'TRY', CN: 'CNY',
  AT: 'EUR', BE: 'EUR', CY: 'EUR', DE: 'EUR', EE: 'EUR', ES: 'EUR', FI: 'EUR', FR: 'EUR',
  GR: 'EUR', HR: 'EUR', IT: 'EUR', LT: 'EUR', LU: 'EUR', LV: 'EUR', MT: 'EUR', NL: 'EUR',
  PT: 'EUR', SI: 'EUR', SK: 'EUR',
};

/** Best-guess currency for a country. The person can change it during onboarding. */
export function currencyFor(code: string | null): string {
  return (code && CURRENCY_BY_COUNTRY[code]) || 'USD';
}

export function countryName(code: string | null): string {
  return ALL_COUNTRIES.find(([c]) => c === code)?.[1] ?? '';
}

/** Countries matching a search, launch countries first when the search is empty. */
export function searchCountries(query: string, limit = 8): { code: string; name: string }[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return PRIORITY_COUNTRIES.map((code) => ({ code, name: countryName(code) }));
  }
  const starts: { code: string; name: string }[] = [];
  const contains: { code: string; name: string }[] = [];
  for (const [code, name] of ALL_COUNTRIES) {
    const n = name.toLowerCase();
    if (n.startsWith(q) || code.toLowerCase() === q) starts.push({ code, name });
    else if (n.includes(q)) contains.push({ code, name });
  }
  const priority = (c: { code: string }) => {
    const i = (PRIORITY_COUNTRIES as readonly string[]).indexOf(c.code);
    return i === -1 ? PRIORITY_COUNTRIES.length : i;
  };
  starts.sort((a, b) => priority(a) - priority(b));
  return [...starts, ...contains].slice(0, limit);
}

export type ServiceDraft = { name: string; price: string };

export type OnboardingDraft = {
  businessName: string;
  country: string | null;
  currency: string;
  businessType: BusinessType | null;
  offersInjectables: boolean | null;
  workspaceMode: WorkspaceMode | null;
  services: ServiceDraft[];
  bookingLink: string;
  voiceWords: [string, string, string];
  samplePost: string;
};

export const emptyDraft = (): OnboardingDraft => ({
  businessName: '',
  country: null,
  currency: 'USD',
  businessType: null,
  offersInjectables: null,
  workspaceMode: null,
  services: [{ name: '', price: '' }],
  bookingLink: '',
  voiceWords: ['', '', ''],
  samplePost: '',
});

export const ONBOARDING_STEPS = [
  'Your business',
  'Business type',
  'How you work',
  'Services and booking',
  'Brand voice',
] as const;

export type StepErrors = Record<string, string>;

export const MAX_SERVICES = 10;

/** Validates one step. Returns field errors keyed by field name; empty when valid. */
export function validateStep(step: number, d: OnboardingDraft): StepErrors {
  const e: StepErrors = {};
  switch (step) {
    case 0: {
      const name = d.businessName.trim();
      if (!name) e.businessName = 'Enter your business name.';
      else if (name.length > 120) e.businessName = 'Keep the name under 120 characters.';
      if (!d.country) e.country = 'Choose the country you trade in.';
      if (!/^[A-Z]{3}$/.test(d.currency)) e.currency = 'Use a three-letter currency code, like AUD or GBP.';
      break;
    }
    case 1:
      if (!d.businessType) e.businessType = 'Choose the option closest to your business.';
      if (d.offersInjectables === null) e.offersInjectables = 'Choose yes or no.';
      break;
    case 2:
      if (!d.workspaceMode) e.workspaceMode = 'Choose how you work. You can change this later in Settings.';
      break;
    case 3: {
      const filled = d.services.filter((s) => s.name.trim() || s.price.trim());
      if (filled.length === 0) e.services = 'Add at least one service you offer.';
      d.services.forEach((s, i) => {
        const hasName = Boolean(s.name.trim());
        const hasPrice = Boolean(s.price.trim());
        if (!hasName && !hasPrice) return;
        if (!hasName) e[`service.${i}.name`] = 'Add the service name.';
        else if (s.name.trim().length > 80) e[`service.${i}.name`] = 'Keep the service name under 80 characters.';
        if (!hasPrice) e[`service.${i}.price`] = 'Add a price.';
        else if (parsePrice(s.price) === null) e[`service.${i}.price`] = 'Enter a price as a number, like 120.';
      });
      if (d.bookingLink.trim() && !normaliseUrl(d.bookingLink))
        e.bookingLink = 'Enter a web address, like https://book.example.com.';
      break;
    }
    case 4: {
      d.voiceWords.forEach((w, i) => {
        const v = w.trim();
        if (!v) e[`voice.${i}`] = 'Add a word.';
        else if (/\s/.test(v)) e[`voice.${i}`] = 'Use one word here.';
        else if (v.length > 24) e[`voice.${i}`] = 'Keep it under 24 characters.';
      });
      if (d.samplePost.length > 2200) e.samplePost = 'Keep the sample under 2,200 characters.';
      break;
    }
  }
  return e;
}

export type OnboardingPayload = {
  p_name: string;
  p_country: string;
  p_currency: string;
  p_business_type: BusinessType;
  p_workspace_mode: WorkspaceMode;
  p_services: { name: string; price: number }[];
  p_booking_link: string | null;
  p_brand_voice: string[];
  p_sample_post: string | null;
};

export function toPayload(d: OnboardingDraft): OnboardingPayload {
  if (!d.country || !d.businessType || !d.workspaceMode) throw new Error('Onboarding is incomplete');
  return {
    p_name: d.businessName.trim(),
    p_country: d.country,
    p_currency: d.currency,
    p_business_type: d.businessType,
    p_workspace_mode: d.workspaceMode,
    p_services: d.services
      .filter((s) => s.name.trim())
      .map((s) => ({ name: s.name.trim(), price: parsePrice(s.price) ?? 0 })),
    p_booking_link: normaliseUrl(d.bookingLink),
    p_brand_voice: d.voiceWords.map((w) => w.trim().toLowerCase()),
    p_sample_post: d.samplePost.trim() || null,
  };
}

/** Creates the business, owner membership and profile in one transaction. */
export async function completeOnboarding(client: SupabaseClient, d: OnboardingDraft): Promise<string> {
  const { data, error } = await client.rpc('complete_onboarding', toPayload(d));
  if (error) throw error;
  const businessId = data as string;
  if (d.offersInjectables) {
    // Best effort: the business already exists, and the owner can change this in Brand settings.
    await client.from('business_profile').update({ offers_injectables: true }).eq('business_id', businessId).then(
      () => undefined,
      () => undefined,
    );
  }
  return businessId;
}

export type BusinessSummary = {
  id: string;
  name: string;
  country: string;
  business_type: BusinessType;
  workspace_mode: WorkspaceMode;
  role: 'owner' | 'front_of_house' | 'integrator' | 'va';
  font_style: 'elegant' | 'modern';
  logo_path: string | null;
};

/** The businesses the signed-in user belongs to (RLS limits the rows). */
export async function fetchMyBusinesses(client: SupabaseClient): Promise<BusinessSummary[]> {
  const { data, error } = await client
    .from('members')
    .select('role, businesses ( id, name, country, business_type, workspace_mode, business_profile ( font_style, logo_path ) )')
    .order('created_at', { ascending: true });
  if (error) throw error;
  type Biz = Omit<BusinessSummary, 'role' | 'font_style' | 'logo_path'> & {
    business_profile: { font_style: BusinessSummary['font_style']; logo_path: string | null } | null;
  };
  type Row = { role: BusinessSummary['role']; businesses: Biz | null };
  return ((data ?? []) as unknown as Row[])
    .filter((r): r is Row & { businesses: Biz } => Boolean(r.businesses))
    .map(({ role, businesses: { business_profile, ...b } }) => ({
      ...b,
      role,
      font_style: business_profile?.font_style ?? 'elegant',
      logo_path: business_profile?.logo_path ?? null,
    }));
}

export type BusinessProfile = {
  business_id: string;
  currency: string;
  services: { name: string; price: number }[];
  booking_link: string | null;
  brand_voice: string[];
  sample_post: string | null;
  font_style: 'elegant' | 'modern';
  logo_path: string | null;
  address: string | null;
  business_number: string | null;
  tax_name: string;
  tax_rate: number;
  /** Missing before the weekly email migration runs; treat as on. */
  weekly_email?: boolean;
  /** Missing before the events migration runs; treat as no. */
  offers_injectables?: boolean;
  instagram_handle?: string;
  voice_guide?: string;
  voice_samples?: string[];
};

export async function fetchProfile(client: SupabaseClient, businessId: string): Promise<BusinessProfile | null> {
  const { data, error } = await client
    .from('business_profile')
    .select(
      'business_id, currency, services, booking_link, brand_voice, sample_post, font_style, logo_path, address, business_number, tax_name, tax_rate, weekly_email, offers_injectables, instagram_handle, voice_guide, voice_samples',
    )
    .eq('business_id', businessId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  // Postgres numeric arrives as a string.
  return { ...(data as BusinessProfile), tax_rate: Number((data as { tax_rate: unknown }).tax_rate ?? 0) };
}

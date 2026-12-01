import { completeOnboarding, currencyFor, emptyDraft, type OnboardingDraft, searchCountries, toPayload, validateStep } from './onboarding';

const complete: OnboardingDraft = {
  businessName: '  Glow Studio ',
  country: 'AU',
  currency: 'AUD',
  businessType: 'clinic',
  offersInjectables: false,
  workspaceMode: 'solo',
  services: [
    { name: 'Hydrafacial', price: '$189' },
    { name: '', price: '' },
  ],
  bookingLink: 'book.example.com',
  voiceWords: ['Warm', 'expert', 'calm '],
  samplePost: '',
};

describe('onboarding steps', () => {
  test('a new draft fails every required step', () => {
    const d = emptyDraft();
    expect(validateStep(0, d)).toMatchObject({ businessName: expect.any(String), country: expect.any(String) });
    expect(validateStep(1, d)).toMatchObject({ businessType: expect.any(String), offersInjectables: expect.any(String) });
    expect(validateStep(2, d)).toHaveProperty('workspaceMode');
    expect(validateStep(3, d)).toHaveProperty('services');
    expect(Object.keys(validateStep(4, d))).toEqual(['voice.0', 'voice.1', 'voice.2']);
  });

  test('a complete draft passes every step', () => {
    for (let s = 0; s < 5; s++) expect(validateStep(s, complete)).toEqual({});
  });

  test('half-filled services and bad links are caught', () => {
    const e = validateStep(3, { ...complete, services: [{ name: 'Peel', price: '' }, { name: '', price: '50' }], bookingLink: 'nope' });
    expect(e).toMatchObject({
      'service.0.price': expect.any(String),
      'service.1.name': expect.any(String),
      bookingLink: expect.any(String),
    });
  });

  test('brand voice words must be single words', () => {
    expect(validateStep(4, { ...complete, voiceWords: ['very warm', 'a', 'b'] })).toHaveProperty(['voice.0']);
  });

  test('currency must be a three-letter code', () => {
    expect(validateStep(0, { ...complete, currency: 'AU' })).toHaveProperty('currency');
  });

  test('payload is trimmed and normalised for the database', () => {
    expect(toPayload(complete)).toEqual({
      p_name: 'Glow Studio',
      p_country: 'AU',
      p_currency: 'AUD',
      p_business_type: 'clinic',
      p_workspace_mode: 'solo',
      p_services: [{ name: 'Hydrafacial', price: 189 }],
      p_booking_link: 'https://book.example.com/',
      p_brand_voice: ['warm', 'expert', 'calm'],
      p_sample_post: null,
    });
  });
});

describe('countries', () => {
  test('empty search lists launch countries first', () => {
    expect(searchCountries('').map((c) => c.code)).toEqual(['AU', 'GB', 'US', 'CA', 'NZ', 'IE']);
  });
  test('search matches names that start with the query first', () => {
    expect(searchCountries('new')[0]).toEqual({ code: 'NZ', name: 'New Zealand' });
    expect(searchCountries('kingdom').map((c) => c.code)).toContain('GB');
  });
  test('currency guesses', () => {
    expect(currencyFor('GB')).toBe('GBP');
    expect(currencyFor('FR')).toBe('EUR');
    expect(currencyFor('BT')).toBe('USD');
  });
});

describe('injectable treatments question', () => {
  function fakeClient() {
    const updates: unknown[] = [];
    const client = {
      rpc: jest.fn(async () => ({ data: 'biz-1', error: null })),
      from: jest.fn(() => ({
        update: (patch: unknown) => ({
          eq: (_col: string, id: string) => {
            updates.push({ patch, id });
            return Promise.resolve({ error: null });
          },
        }),
      })),
    };
    return { client, updates };
  }

  test('a yes is saved on the new business profile', async () => {
    const { client, updates } = fakeClient();
    await expect(completeOnboarding(client as never, { ...complete, offersInjectables: true })).resolves.toBe('biz-1');
    expect(updates).toEqual([{ patch: { offers_injectables: true }, id: 'biz-1' }]);
  });

  test('a no leaves the safe default alone', async () => {
    const { client, updates } = fakeClient();
    await completeOnboarding(client as never, complete);
    expect(updates).toEqual([]);
  });
});

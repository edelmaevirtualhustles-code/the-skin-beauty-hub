import {
  advertisingReviewPrompt,
  ASSETS,
  buildKit,
  CATEGORIES,
  CATEGORY_ORDER,
  defaultEventDate,
  type EventCategory,
  type EventDetails,
  eventPatch,
  hemisphereOf,
  kitText,
  needsReview,
  quarterOf,
  QUARTERS,
  recommendCategory,
  safeguardIssues,
  seasonOf,
  taskInstructions,
  validateEvent,
} from './events';

const event = (category: EventCategory = 'consultation_day', extra: Partial<Parameters<typeof buildKit>[0]> = {}) => ({
  category,
  name: 'Autumn Skin Evening',
  event_date: '2027-04-15',
  start_time: '18:30',
  location: '12 Rose St',
  capacity: 20,
  audience: 'new clients',
  offer: 'a skin analysis',
  services: ['Hydrafacial'],
  booking_link: 'https://book.example.com/rose',
  ...extra,
});

describe('planning', () => {
  test('hemisphere and seasons follow the country', () => {
    expect(hemisphereOf('au')).toBe('southern');
    expect(hemisphereOf('GB')).toBe('northern');
    expect(seasonOf(1, 'southern')).toMatch(/summer/i);
    expect(seasonOf(1, 'northern')).toMatch(/winter/i);
  });

  test('every quarter gets a suggestion, adapted to business type', () => {
    for (const q of QUARTERS) {
      expect(CATEGORY_ORDER).toContain(recommendCategory(q, { country: 'GB', business_type: 'clinic' }));
    }
    expect(recommendCategory(1, { country: 'AU', business_type: 'clinic' })).toBe('creator_event');
    expect(recommendCategory(1, { country: 'AU', business_type: 'solo_therapist' })).toBe('local_collaboration');
    expect(recommendCategory(2, { country: 'GB', business_type: 'skincare_retail' })).toBe('product_launch');
  });

  test('quarters and default dates line up', () => {
    expect(quarterOf('2027-01-01')).toBe(1);
    expect(quarterOf('2027-06-30')).toBe(2);
    expect(quarterOf('2027-12-31')).toBe(4);
    for (const q of QUARTERS) expect(quarterOf(defaultEventDate(2027, q))).toBe(q);
  });
});

describe('event details', () => {
  const blank: EventDetails = { name: 'Evening', objective: '', event_date: '2027-03-15', start_time: '', location: '', audience: '', offer: '', services: [], capacity: '', budget: '', booking_link: '' };

  test('a minimal event is valid', () => {
    expect(validateEvent(blank)).toEqual({});
  });

  test('explains each problem in plain words', () => {
    const e = validateEvent({ ...blank, name: ' ', event_date: '2027-02-30', start_time: '6pm', capacity: '0', budget: 'lots', booking_link: 'book.example.com' });
    expect(Object.keys(e).sort()).toEqual(['booking_link', 'budget', 'capacity', 'event_date', 'name', 'start_time']);
  });

  test('the patch trims text and turns numbers into numbers', () => {
    expect(eventPatch({ ...blank, name: ' Evening ', capacity: '20', budget: '', booking_link: ' ' })).toMatchObject({ name: 'Evening', capacity: 20, budget: null, booking_link: null });
  });
});

describe('campaign kit', () => {
  test('writes all 19 pieces with the event details and tracked links', () => {
    const kit = buildKit(event(), { businessName: 'Rose Clinic', bookingLink: null });
    expect(Object.keys(kit).sort()).toEqual(ASSETS.map((a) => a.kind).sort());
    for (const text of Object.values(kit)) expect(text.trim().length).toBeGreaterThan(20);
    expect(kit.announcement).toContain('Autumn Skin Evening');
    expect(kit.announcement).toContain('18:30');
    expect(kit.announcement).toContain('utm_source=skinbeautyhub');
    expect(kit.announcement).toContain('utm_medium=social');
    expect(kit.email_invitation).toContain('utm_medium=email');
  });

  test('falls back to "reply to save your place" without any link', () => {
    const kit = buildKit(event('vip_appreciation', { booking_link: null }), { businessName: 'Rose Clinic', bookingLink: null });
    expect(kit.announcement).toContain('Reply to save your place.');
    expect(Object.values(kit).join('\n')).not.toMatch(/https?:/);
  });

  test.each(CATEGORY_ORDER)('the %s template passes its own safeguards', (category) => {
    const kit = buildKit(event(category, { services: [] }), { businessName: 'Rose Clinic', bookingLink: 'https://book.example.com' });
    for (const [kind, text] of Object.entries(kit)) expect([kind, safeguardIssues(text)]).toEqual([kind, []]);
    expect(CATEGORIES[category].name.length).toBeGreaterThan(3);
  });

  test('Copy All lists every piece under its group, marking approvals', () => {
    const text = kitText({ name: 'Evening', event_date: '2027-03-15' }, [
      { kind: 'thank_you', content: 'Thanks!', status: 'draft' },
      { kind: 'announcement', content: 'Come along', status: 'approved' },
    ]);
    expect(text.indexOf('BEFORE THE EVENT')).toBeLessThan(text.indexOf('AFTER THE EVENT'));
    expect(text).toContain('Event announcement (approved)\nCome along');
    expect(text).not.toContain('ON THE DAY');
  });

  test('task instructions say where the copy goes', () => {
    expect(taskInstructions('sms_invitation', 'Evening')).toMatch(/marketing texts/);
    expect(taskInstructions('thank_you', 'Evening')).toMatch(/Event: Evening/);
  });
});

describe('safeguards', () => {
  test('blocks injectables, guarantees and absolute claims', () => {
    expect(safeguardIssues('Book your lip fillers tonight')).toHaveLength(1);
    expect(safeguardIssues('Anti-wrinkle injections, guaranteed results, painless')).toHaveLength(3);
    expect(safeguardIssues('See our before and after gallery and testimonials')).toHaveLength(2);
    expect(safeguardIssues('Join us for a skin consultation evening')).toEqual([]);
  });

  test('treatment content needs review, general content does not', () => {
    expect(needsReview('A relaxed evening of drinks and skin chat')).toBe(false);
    expect(needsReview('Try an LED facial on the night')).toBe(true);
    expect(needsReview('A relaxed evening', ['Peel'])).toBe(true);
    expect(needsReview('Botox evening')).toBe(true);
  });

  test('advertising prompts name the right rules', () => {
    expect(advertisingReviewPrompt('au')).toMatch(/AHPRA/);
    expect(advertisingReviewPrompt('GB')).toMatch(/CAP Code/);
    expect(advertisingReviewPrompt('US')).toMatch(/FTC/);
    expect(advertisingReviewPrompt('ZA')).toMatch(/local advertising rules/);
  });
});

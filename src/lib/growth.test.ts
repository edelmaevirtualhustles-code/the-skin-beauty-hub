import { designFileName, layoutDesign, toSvg, wrap } from './designs';
import { campaignSlug, summariseBookings, trackedBookingLink, validateCheckin, weekStart } from './growth';
import { monthlyEquivalent, PRICE_LINE, SETUP_FEE_LINE } from './plans';

describe('pricing', () => {
  test('shows the monthly equivalent of the weekly price', () => {
    expect(monthlyEquivalent(59)).toBe(256);
    expect(PRICE_LINE).toBe('$59 a week, about $256 a month');
    expect(SETUP_FEE_LINE).toBe('One-time setup: $149');
  });
});

describe('trackable booking links', () => {
  test('adds UTM tags and keeps existing parameters', () => {
    expect(trackedBookingLink('https://book.example.com/glow?staff=2', 'December Glow!')).toBe(
      'https://book.example.com/glow?staff=2&utm_source=skinbeautyhub&utm_medium=social&utm_campaign=december-glow',
    );
  });
  test('replaces old tags and refuses non-web links', () => {
    expect(trackedBookingLink('https://b.com/?utm_campaign=old', 'New')).toBe('https://b.com/?utm_campaign=new&utm_source=skinbeautyhub&utm_medium=social');
    expect(trackedBookingLink('javascript:alert(1)', 'x')).toBeNull();
    expect(trackedBookingLink('not a url', 'x')).toBeNull();
  });
  test('slugs accents and symbols', () => {
    expect(campaignSlug('Été Glow — 20% off')).toBe('ete-glow-20-off');
    expect(campaignSlug('!!!')).toBe('campaign');
  });
});

describe('bookings', () => {
  const today = new Date(2026, 11, 15); // 15 Dec 2026
  test('sums this month and last month by campaign', () => {
    const s = summariseBookings(
      [
        { campaign: 'December', checkin_date: '2026-12-02', bookings: 3 },
        { campaign: 'Reactivation', checkin_date: '2026-12-10', bookings: 5 },
        { campaign: 'December', checkin_date: '2026-12-14', bookings: 1 },
        { campaign: 'November', checkin_date: '2026-11-20', bookings: 2 },
        { campaign: 'October', checkin_date: '2026-10-20', bookings: 9 },
      ],
      today,
    );
    expect(s).toEqual({
      thisMonth: 9,
      lastMonth: 2,
      byCampaign: [
        { campaign: 'Reactivation', bookings: 5 },
        { campaign: 'December', bookings: 4 },
      ],
    });
  });
  test('validates the check-in', () => {
    expect(validateCheckin('', '0')).toEqual({ campaign: expect.any(String), bookings: expect.any(String) });
    expect(validateCheckin('December', '2.5').bookings).toBeDefined();
    expect(validateCheckin('December', '3')).toEqual({});
  });
  test('weeks start on Monday', () => {
    expect(weekStart(new Date(2026, 11, 6))).toBe('2026-11-30'); // Sunday
    expect(weekStart(new Date(2026, 10, 30))).toBe('2026-11-30'); // Monday
    expect(weekStart(new Date(2026, 11, 2))).toBe('2026-11-30'); // Wednesday
  });
});

describe('branded designs', () => {
  const input = {
    businessName: 'Glow & Co',
    headline: 'Hydrating facial',
    price: '$120.00',
    offer: 'Free LED add-on this December',
    cta: 'Book your spot',
    accent: '#650D28',
    fontStyle: 'elegant' as const,
    logo: null,
  };
  test('wraps long text and caps the lines', () => {
    expect(wrap('one two three four five six', 9)).toEqual(['one two', 'three', 'four five', 'six'].slice(0, 3).map((l, i) => (i === 2 ? 'four five…' : l)));
    expect(wrap('short', 20)).toEqual(['short']);
  });
  test('uses the heading font for the font style and escapes text', () => {
    const svg = toSvg(layoutDesign('offer-dark', input));
    expect(svg).toContain('LibreBaskerville_700Bold');
    expect(svg).toContain('Glow &amp; Co');
    expect(svg).toContain('FREE LED ADD-ON');
    expect(toSvg(layoutDesign('offer-dark', { ...input, fontStyle: 'modern' }))).not.toContain('LibreBaskerville');
  });
  test('puts the logo in when there is one, and stories are 1080 x 1920', () => {
    const d = layoutDesign('story-light', { ...input, logo: 'data:image/png;base64,AAAA' });
    expect(d.height).toBe(1920);
    expect(d.shapes.some((s) => s.type === 'image')).toBe(true);
    expect(designFileName('Glow & Co', 'story-light', 'png')).toBe('glow-co-story-light.png');
  });
});

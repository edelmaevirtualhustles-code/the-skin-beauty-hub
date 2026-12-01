/**
 * Events & Community Builder, phase 1: the quarterly planner, the 12 event
 * templates, the 19-asset campaign kit, the aesthetics safeguard check and the
 * shared task list. The kit is written from the event and business details
 * without AI, so it always works; AI rewrites are optional (see ai.ts).
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { trackedBookingLink } from './growth';
import type { BusinessSummary } from './onboarding';

export type EventCategory =
  | 'new_client_welcome'
  | 'consultation_day'
  | 'education_workshop'
  | 'masterclass'
  | 'creator_event'
  | 'vip_appreciation'
  | 'product_launch'
  | 'seasonal'
  | 'networking'
  | 'local_collaboration'
  | 'membership_intro'
  | 'loyalty';

/** Matches the shared rows in public.event_templates. */
export const CATEGORIES: Record<EventCategory, { name: string; objective: string; guestPromise: string }> = {
  new_client_welcome: { name: 'New Client Welcome Evening', objective: 'Meet new local clients and book first consultations', guestPromise: 'meet the team, tour the space and get a first-visit offer' },
  consultation_day: { name: 'Skin Consultation Day', objective: 'Fill the book with skin consultations', guestPromise: 'get a one-to-one skin consultation and a plan made for your skin' },
  education_workshop: { name: 'Skincare Education Workshop', objective: 'Build trust by teaching, then invite guests to book', guestPromise: 'learn how to care for your skin, with time for your questions' },
  masterclass: { name: 'Beauty Masterclass', objective: 'Show your expertise and sell the products you use', guestPromise: 'learn a technique hands-on and try the products we use' },
  creator_event: { name: 'Local Creator Evening', objective: 'Reach new local audiences through creators', guestPromise: 'experience our services and share what you love' },
  vip_appreciation: { name: 'VIP Client Appreciation', objective: 'Thank loyal clients and encourage rebooking and referrals', guestPromise: 'enjoy an evening of thanks, just for our regulars' },
  product_launch: { name: 'Product Launch', objective: 'Launch a new product or service with a full room', guestPromise: 'be the first to see and try something new' },
  seasonal: { name: 'Seasonal Skin Event', objective: 'Help clients prepare their skin for the season ahead', guestPromise: 'find out what the new season means for your skin' },
  networking: { name: 'Community Networking Morning', objective: 'Build local relationships that send you clients', guestPromise: 'meet other local business owners and neighbours' },
  local_collaboration: { name: 'Local Business Collaboration', objective: 'Share audiences with a complementary local business', guestPromise: 'enjoy an event from two local businesses you love' },
  membership_intro: { name: 'Membership Introduction Evening', objective: 'Sign clients up to your membership or treatment plan', guestPromise: 'find out how our membership works, with a founding offer' },
  loyalty: { name: 'Client Loyalty Experience', objective: 'Reward regulars and bring lapsed clients back', guestPromise: 'enjoy rewards for being part of our community' },
};

export const CATEGORY_ORDER = Object.keys(CATEGORIES) as EventCategory[];

// ---------------------------------------------------------------------------
// Quarterly recommendations
// ---------------------------------------------------------------------------

const SOUTHERN = new Set(['AU', 'NZ', 'ZA', 'AR', 'BR', 'CL', 'UY', 'PY', 'BO', 'PE', 'FJ', 'MU', 'NA', 'BW', 'LS', 'SZ', 'MZ', 'MG', 'ZW', 'ZM', 'MW', 'AO']);

export type Hemisphere = 'northern' | 'southern';
export const hemisphereOf = (country: string): Hemisphere => (SOUTHERN.has(country.toUpperCase()) ? 'southern' : 'northern');

export type Quarter = 1 | 2 | 3 | 4;
export const QUARTERS: Quarter[] = [1, 2, 3, 4];

/** Season each quarter mostly falls in, by hemisphere. */
export function seasonOf(q: Quarter, h: Hemisphere): string {
  const north = ['winter', 'spring', 'summer', 'autumn'];
  const south = ['summer', 'autumn', 'winter', 'spring'];
  return (h === 'northern' ? north : south)[q - 1]!;
}

/**
 * One suggested event per quarter, adapted to hemisphere and business type.
 * Every suggestion is suitable for aesthetics clinics (no injectables).
 */
export function recommendCategory(q: Quarter, business: Pick<BusinessSummary, 'country' | 'business_type'>): EventCategory {
  const h = hemisphereOf(business.country);
  const retail = business.business_type === 'skincare_retail';
  const solo = business.business_type === 'solo_therapist' || business.business_type === 'mobile';
  const plan: Record<Hemisphere, EventCategory[]> = {
    // Q1 new year, Q2 spring skin, Q3 summer reach, Q4 holiday thanks.
    northern: ['new_client_welcome', 'seasonal', 'creator_event', 'vip_appreciation'],
    // Q1 summer reach, Q2 autumn consults, Q3 winter education, Q4 spring and holiday thanks.
    southern: ['creator_event', 'consultation_day', 'education_workshop', 'vip_appreciation'],
  };
  let pick = plan[h][q - 1]!;
  if (retail && (pick === 'consultation_day' || pick === 'seasonal')) pick = 'product_launch';
  if (solo && pick === 'creator_event') pick = 'local_collaboration';
  return pick;
}

export const quarterOf = (isoDay: string): Quarter => (Math.floor((Number(isoDay.slice(5, 7)) - 1) / 3) + 1) as Quarter;

/** A sensible default date: the 15th of the middle month of the quarter. */
export const defaultEventDate = (year: number, q: Quarter) => `${year}-${String((q - 1) * 3 + 2).padStart(2, '0')}-15`;

export function formatEventDate(isoDay: string): string {
  const d = new Date(`${isoDay}T00:00:00Z`);
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

export type EventStatus = 'planned' | 'completed' | 'archived';

export type EventRecord = {
  id: string;
  business_id: string;
  category: EventCategory;
  name: string;
  objective: string;
  event_date: string;
  start_time: string;
  location: string;
  capacity: number | null;
  budget: number | null;
  audience: string;
  services: string[];
  offer: string;
  booking_link: string | null;
  status: EventStatus;
};

export type EventDetails = Pick<EventRecord, 'name' | 'objective' | 'event_date' | 'start_time' | 'location' | 'audience' | 'offer' | 'services'> & {
  capacity: string;
  budget: string;
  booking_link: string;
};

export function detailsOf(e: EventRecord): EventDetails {
  return {
    name: e.name,
    objective: e.objective,
    event_date: e.event_date,
    start_time: e.start_time,
    location: e.location,
    audience: e.audience,
    offer: e.offer,
    services: e.services,
    capacity: e.capacity == null ? '' : String(e.capacity),
    budget: e.budget == null ? '' : String(e.budget),
    booking_link: e.booking_link ?? '',
  };
}

const isRealDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

export function validateEvent(d: EventDetails): Record<string, string> {
  const e: Record<string, string> = {};
  if (!d.name.trim()) e.name = 'Give the event a name.';
  else if (d.name.trim().length > 80) e.name = 'Keep the name under 80 characters.';
  if (!isRealDate(d.event_date.trim())) e.event_date = 'Enter the date as year-month-day, like 2027-03-15.';
  if (d.start_time.trim() && !/^([01]\d|2[0-3]):[0-5]\d$/.test(d.start_time.trim())) e.start_time = 'Use 24-hour time, like 18:30.';
  if (d.capacity.trim() && !(Number.isInteger(Number(d.capacity)) && Number(d.capacity) >= 1 && Number(d.capacity) <= 5000)) e.capacity = 'Enter a whole number of guests, from 1 to 5,000.';
  if (d.budget.trim() && !(Number.isFinite(Number(d.budget)) && Number(d.budget) >= 0)) e.budget = 'Enter an amount, like 300.';
  if (d.booking_link.trim() && !/^https?:\/\/\S+$/.test(d.booking_link.trim())) e.booking_link = 'Enter the full link, starting with https://';
  if (d.location.length > 200) e.location = 'Keep the location under 200 characters.';
  if (d.audience.length > 200) e.audience = 'Keep this under 200 characters.';
  if (d.offer.length > 200) e.offer = 'Keep the offer under 200 characters.';
  return e;
}

export function eventPatch(d: EventDetails) {
  return {
    name: d.name.trim(),
    objective: d.objective.trim(),
    event_date: d.event_date.trim(),
    start_time: d.start_time.trim(),
    location: d.location.trim(),
    audience: d.audience.trim(),
    offer: d.offer.trim(),
    services: d.services,
    capacity: d.capacity.trim() ? Number(d.capacity) : null,
    budget: d.budget.trim() ? Number(d.budget) : null,
    booking_link: d.booking_link.trim() || null,
  };
}

const EVENT_COLUMNS = 'id, business_id, category, name, objective, event_date, start_time, location, capacity, budget, audience, services, offer, booking_link, status';

function normalise(row: Record<string, unknown>): EventRecord {
  const r = row as unknown as EventRecord;
  return { ...r, budget: r.budget == null ? null : Number(r.budget) };
}

export async function fetchEvents(client: SupabaseClient, businessId: string): Promise<EventRecord[]> {
  const { data, error } = await client.from('events').select(EVENT_COLUMNS).eq('business_id', businessId).order('event_date');
  if (error) throw error;
  return (data ?? []).map(normalise);
}

export async function fetchEvent(client: SupabaseClient, id: string): Promise<EventRecord | null> {
  const { data, error } = await client.from('events').select(EVENT_COLUMNS).eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? normalise(data) : null;
}

export async function createEvent(
  client: SupabaseClient,
  businessId: string,
  input: { category: EventCategory; name: string; event_date: string; booking_link: string | null },
): Promise<EventRecord> {
  const { data, error } = await client
    .from('events')
    .insert({ business_id: businessId, ...input, objective: CATEGORIES[input.category].objective })
    .select(EVENT_COLUMNS)
    .single();
  if (error) throw error;
  return normalise(data);
}

export async function updateEvent(client: SupabaseClient, id: string, patch: Partial<ReturnType<typeof eventPatch>> & { status?: EventStatus }) {
  const { error } = await client.from('events').update(patch).eq('id', id);
  if (error) throw error;
}

export async function duplicateEvent(client: SupabaseClient, id: string, eventDate: string): Promise<string> {
  const { data, error } = await client.rpc('duplicate_event', { p_event_id: id, p_event_date: eventDate });
  if (error) throw error;
  return (data as { id: string }).id;
}

// ---------------------------------------------------------------------------
// Campaign kit
// ---------------------------------------------------------------------------

export type AssetKind =
  | 'announcement' | 'save_the_date' | 'landing_page' | 'registration_form' | 'instagram_captions'
  | 'story_sequence' | 'reel_scripts' | 'facebook_event' | 'email_invitation' | 'sms_invitation'
  | 'countdown' | 'reminders' | 'collaboration_outreach' | 'front_of_house' | 'run_sheet'
  | 'thank_you' | 'consultation_follow_up' | 'nurture_sequence' | 'feedback_questionnaire';

export type AssetGroup = 'before' | 'day' | 'after';

export const ASSETS: { kind: AssetKind; label: string; group: AssetGroup }[] = [
  { kind: 'announcement', label: 'Event announcement', group: 'before' },
  { kind: 'save_the_date', label: 'Save-the-date message', group: 'before' },
  { kind: 'landing_page', label: 'Event landing page copy', group: 'before' },
  { kind: 'registration_form', label: 'Registration form copy', group: 'before' },
  { kind: 'instagram_captions', label: 'Instagram captions', group: 'before' },
  { kind: 'story_sequence', label: 'Instagram Story sequence', group: 'before' },
  { kind: 'reel_scripts', label: 'Reel hooks and script', group: 'before' },
  { kind: 'facebook_event', label: 'Facebook event description', group: 'before' },
  { kind: 'email_invitation', label: 'Email invitation', group: 'before' },
  { kind: 'sms_invitation', label: 'SMS invitation', group: 'before' },
  { kind: 'countdown', label: 'Countdown content', group: 'before' },
  { kind: 'reminders', label: 'Event reminder messages', group: 'before' },
  { kind: 'collaboration_outreach', label: 'Local collaboration outreach', group: 'before' },
  { kind: 'front_of_house', label: 'Front-of-house script', group: 'day' },
  { kind: 'run_sheet', label: 'Event-day run sheet', group: 'day' },
  { kind: 'thank_you', label: 'Attendee thank-you message', group: 'after' },
  { kind: 'consultation_follow_up', label: 'Consultation follow-up', group: 'after' },
  { kind: 'nurture_sequence', label: 'Post-event nurture sequence', group: 'after' },
  { kind: 'feedback_questionnaire', label: 'Feedback questionnaire', group: 'after' },
];

export const GROUP_LABELS: Record<AssetGroup, string> = { before: 'Before the event', day: 'On the day', after: 'After the event' };
export const assetLabel = (k: AssetKind) => ASSETS.find((a) => a.kind === k)!.label;

export type KitContext = { businessName: string; bookingLink: string | null };

/** Writes all 19 assets from the event and business details. Every line is editable. */
export function buildKit(e: Pick<EventRecord, 'category' | 'name' | 'event_date' | 'start_time' | 'location' | 'capacity' | 'audience' | 'offer' | 'services' | 'booking_link'>, ctx: KitContext): Record<AssetKind, string> {
  const c = CATEGORIES[e.category];
  const biz = ctx.businessName;
  const when = `${formatEventDate(e.event_date)}${e.start_time ? ` at ${e.start_time}` : ''}`;
  const where = e.location.trim() || `${biz}`;
  const link = (medium: string) => {
    const base = e.booking_link || ctx.bookingLink;
    return base ? trackedBookingLink(base, e.name, medium) ?? base : null;
  };
  const rsvp = (medium: string) => (link(medium) ? `Save your place: ${link(medium)}` : 'Reply to save your place.');
  const offer = e.offer.trim();
  const offerLine = offer ? ` Guests get ${offer.replace(/\.$/, '')}.` : '';
  const topics = e.services.length ? e.services.join(', ') : null;
  const topicLine = topics ? ` We'll focus on ${topics}.` : '';
  const spaces = e.capacity ? ` Places are limited to ${e.capacity}.` : ' Places are limited.';
  const forWho = e.audience.trim() ? ` It's for ${e.audience.trim().replace(/\.$/, '')}.` : '';

  return {
    announcement: `You're invited: ${e.name} at ${biz}. ${when}, ${where}. Come along to ${c.guestPromise}.${topicLine}${offerLine}${spaces} ${rsvp('social')}`,
    save_the_date: `Save the date: ${e.name}, ${when}, at ${where}. More details soon, and we'd love you to be there.`,
    landing_page: [
      `Headline: ${e.name}`,
      `Subheading: ${when} at ${where}`,
      '',
      `Join ${biz} to ${c.guestPromise}.${forWho}${topicLine}`,
      offer ? `Your event offer: ${offer}.` : '',
      '',
      'What to expect:',
      '- A warm welcome and time to ask your questions',
      `- Expert guidance from the ${biz} team`,
      '- Personal recommendations, with no pressure to book',
      '',
      `${spaces.trim()} ${link('landing') ? `Button: Save my place (${link('landing')})` : 'Button: Save my place'}`,
    ].filter((l, i, all) => l !== '' || all[i - 1] !== '').join('\n'),
    registration_form: [
      `Form title: Save your place at ${e.name}`,
      'Fields: First name, Last name, Email, Mobile (optional), "What would you most like to learn or ask about?" (optional)',
      `Consent tick box: "Yes, ${biz} can email or text me about future events and offers. I can unsubscribe any time."`,
      `Confirmation message: Thank you, you're on the list for ${e.name} on ${when}. We'll send a reminder before the day.`,
    ].join('\n'),
    instagram_captions: [
      `1. ${e.name} is coming to ${biz} on ${formatEventDate(e.event_date)}. Come and ${c.guestPromise}.${offerLine} Link in bio to save your place.`,
      `2. Questions about your skin? Bring them to ${e.name}.${topicLine} Spaces are limited, so grab yours via the link in bio.`,
      `3. Who's coming? Tag a friend you'd bring to ${e.name} on ${formatEventDate(e.event_date)}.`,
    ].join('\n\n'),
    story_sequence: [
      `Slide 1: Something special is happening at ${biz}...`,
      `Slide 2: ${e.name}, ${when}`,
      `Slide 3: Come and ${c.guestPromise}.`,
      offer ? `Slide 4: Event offer: ${offer}` : `Slide 4: ${spaces.trim()}`,
      `Slide 5: Tap the link sticker to save your place.${link('story') ? ` (${link('story')})` : ''}`,
    ].join('\n'),
    reel_scripts: [
      `Hook 1: "Here's what happens at our ${e.name}..."`,
      `Hook 2: "The one evening I'd tell every local to come to."`,
      `Hook 3: "Questions about your skin? Bring them here."`,
      '',
      'Script (15 to 20 seconds):',
      `- Opening shot: the ${biz} space being set up`,
      `- Voiceover: "On ${formatEventDate(e.event_date)} we're opening our doors for ${e.name}."`,
      `- Show the team and the experience. Voiceover: "Come and ${c.guestPromise}."`,
      `- End card: date, time and "Link in bio to save your place."`,
    ].join('\n'),
    facebook_event: `${e.name}\n\n${when} at ${where}\n\nJoin ${biz} to ${c.guestPromise}.${forWho}${topicLine}${offerLine}${spaces}\n\n${rsvp('facebook')}`,
    email_invitation: [
      `Subject: You're invited to ${e.name}`,
      `Preview: ${formatEventDate(e.event_date)} at ${biz}`,
      '',
      'Hi {first name},',
      '',
      `We'd love you to join us for ${e.name} on ${when} at ${where}. It's a chance to ${c.guestPromise}.${topicLine}${offerLine}`,
      '',
      `${spaces.trim()} ${rsvp('email')}`,
      '',
      `See you soon,\nThe ${biz} team`,
    ].join('\n'),
    sms_invitation: `${biz}: you're invited to ${e.name}, ${formatEventDate(e.event_date)}${e.start_time ? ` ${e.start_time}` : ''}. ${link('sms') ? `Save your place: ${link('sms')}` : 'Reply YES to save your place.'} Reply STOP to opt out.`,
    countdown: [
      `2 weeks to go: ${e.name} is two weeks away. ${spaces.trim()}`,
      `1 week to go: one week until ${e.name}. Have you saved your place?`,
      `Tomorrow: ${e.name} is tomorrow. We can't wait to see you.`,
      `Today: doors open${e.start_time ? ` at ${e.start_time}` : ' soon'}. See you at ${where}.`,
    ].join('\n'),
    reminders: [
      `Email, 2 days before: Hi {first name}, a quick reminder that ${e.name} is on ${when} at ${where}. Can't make it? Reply and we'll offer your place to someone on the waitlist.`,
      `SMS, morning of: ${biz}: see you today${e.start_time ? ` at ${e.start_time}` : ''} for ${e.name}. Reply STOP to opt out.`,
    ].join('\n\n'),
    collaboration_outreach: `Hi {name}, I'm from ${biz}. We're hosting ${e.name} on ${formatEventDate(e.event_date)}, and I think your audience would love it. Would you be open to co-hosting or sharing it with your community? We'd promote your business to our clients too. If you're a creator and we offer a paid or gifted spot, we'll agree what you'll share and how you'll label it as an ad or gifted.`,
    front_of_house: [
      `Greeting: "Welcome to ${e.name}! I'm {name}. Can I take your name to check you in?"`,
      `During: "Have you visited ${biz} before? What would you most like to ask about tonight?"`,
      `Booking: "Would you like me to book you a consultation while you're here? I can find a time that suits you."`,
      `Goodbye: "Thank you so much for coming. We'll send you a little thank-you message tomorrow."`,
    ].join('\n'),
    run_sheet: [
      `${e.name}, ${when}, ${where}`,
      '',
      '2 hours before: set up the space, check products, print the guest list',
      '30 minutes before: team briefing, front-of-house script, consultation booking times ready',
      `${e.start_time || 'Start'}: doors open, welcome and check-in`,
      '+15 minutes: welcome talk from the host',
      '+30 minutes: main session or demonstrations',
      '+60 minutes: questions, consultation bookings and offers',
      '+90 minutes: thank everyone and close',
      'After: record attendance, bookings and sales',
    ].join('\n'),
    thank_you: `Hi {first name}, thank you for coming to ${e.name}. It was lovely to see you.${offer ? ` Your event offer (${offer}) is ready whenever you'd like to use it.` : ''} ${link('email') ? `Book your next visit: ${link('email')}` : 'Reply to book your next visit.'}`,
    consultation_follow_up: `Hi {first name}, it was great to chat at ${e.name}. Would you like to book the consultation we talked about? ${link('email') ? `Choose a time that suits you: ${link('email')}` : 'Reply with a day that suits you and we will find a time.'} Your consultation is with a qualified member of our team, who'll recommend what suits your skin.`,
    nurture_sequence: [
      `Day 1: Thank you for coming to ${e.name}. Here's a quick recap of what we covered.`,
      `Day 4: A tip from the team to keep your skin happy, plus a reminder of your event offer${offer ? ` (${offer})` : ''}.`,
      `Day 10: Real questions from guests at ${e.name}, answered.`,
      `Day 21: We'd love to see you again. ${link('email') ? `Book here: ${link('email')}` : 'Reply to book.'}`,
    ].join('\n'),
    feedback_questionnaire: [
      `1. How would you rate ${e.name}? (1 to 5)`,
      '2. What did you enjoy most?',
      '3. What could we do better next time?',
      '4. Would you come to another event like this? (Yes / No / Maybe)',
      '5. Would you like us to book you a consultation? (Yes / Not right now)',
    ].join('\n'),
  };
}

// ---------------------------------------------------------------------------
// Aesthetics marketing safeguards
// ---------------------------------------------------------------------------

const BLOCKED: { pattern: RegExp; reason: string }[] = [
  { pattern: /\b(botox|anti[- ]?wrinkle injections?|dermal fillers?|lip fillers?|fillers?|injectables?|injections?|neuromodulators?|dysport|xeomin)\b/i, reason: 'Event and creator campaigns cannot promote cosmetic injections. Focus on skin consultations, education and non-injectable treatments.' },
  { pattern: /\b(guarantee[ds]?|guaranteed results?)\b/i, reason: 'Remove guarantees. Treatment results vary from person to person.' },
  { pattern: /\b(100% (safe|effective|results?)|risk[- ]free|pain[- ]?free|painless|no side effects|permanent results?|miracle|cures?d?)\b/i, reason: 'Remove absolute or misleading claims, such as "risk-free", "painless" or "permanent".' },
  { pattern: /\bbefore[- ](and|&)[- ]after\b/i, reason: 'Before-and-after images and claims need your approval and must follow your local advertising rules.' },
  { pattern: /\b(testimonials?|reviews? say|our clients say)\b/i, reason: 'Check any testimonial is genuine, permitted in your country, and doesn’t promise results.' },
];

/** Plain-language problems the owner must fix or check before publishing. */
export function safeguardIssues(text: string): string[] {
  return BLOCKED.filter((b) => b.pattern.test(text)).map((b) => b.reason);
}

const TREATMENT_WORDS = /\b(treatments?|facials?|peels?|led|needling|microneedling|laser|ipl|dermaplaning|microdermabrasion|hydrafacial|consultations?)\b/i;

/** Treatment-related content, or anything with a safeguard issue, needs the owner's approval. */
export function needsReview(text: string, services: string[] = []): boolean {
  return safeguardIssues(text).length > 0 || services.length > 0 || TREATMENT_WORDS.test(text);
}

/** The prompt shown before publishing anything treatment-related, by country. */
export function advertisingReviewPrompt(country: string): string {
  const c = country.toUpperCase();
  if (c === 'AU') return 'Australia: check this against the AHPRA guidelines for advertising regulated health services and the TGA rules for therapeutic goods. No testimonials about clinical treatments.';
  if (c === 'NZ') return 'New Zealand: check this against the Advertising Standards Authority Therapeutic and Health Advertising Code.';
  if (c === 'GB') return 'United Kingdom: check this against the CAP Code from the Advertising Standards Authority, including the rules on cosmetic interventions.';
  if (c === 'IE') return 'Ireland: check this against the ASAI code and any Medical Council or NMBI rules that apply to your team.';
  if (c === 'US') return 'United States: check this against FTC rules on health claims and endorsements, and your state board rules.';
  if (c === 'CA') return 'Canada: check this against the Canadian Code of Advertising Standards and your provincial college rules.';
  return 'Check this against your local advertising rules for health and beauty services before you publish.';
}

// ---------------------------------------------------------------------------
// Saving the kit
// ---------------------------------------------------------------------------

export type AssetStatus = 'draft' | 'needs_review' | 'approved';
export type EventAsset = { id: string; event_id: string; kind: AssetKind; content: string; status: AssetStatus; approved_at: string | null };

export async function fetchAssets(client: SupabaseClient, eventId: string): Promise<EventAsset[]> {
  const { data, error } = await client.from('event_assets').select('id, event_id, kind, content, status, approved_at').eq('event_id', eventId);
  if (error) throw error;
  const order = new Map(ASSETS.map((a, i) => [a.kind, i]));
  return ((data ?? []) as EventAsset[]).sort((a, b) => order.get(a.kind)! - order.get(b.kind)!);
}

export async function saveAssets(client: SupabaseClient, eventId: string, items: { kind: AssetKind; content: string }[], services: string[] = []): Promise<EventAsset[]> {
  const payload = items.map((i) => ({ kind: i.kind, content: i.content, needs_review: needsReview(i.content, services) }));
  const { data, error } = await client.rpc('save_event_assets', { p_event_id: eventId, p_assets: payload });
  if (error) throw error;
  return data as EventAsset[];
}

export async function approveAsset(client: SupabaseClient, assetId: string): Promise<EventAsset> {
  const { data, error } = await client.rpc('approve_event_asset', { p_asset_id: assetId });
  if (error) throw error;
  return data as EventAsset;
}

/** All assets as one document, for Copy All and Export. */
export function kitText(e: Pick<EventRecord, 'name' | 'event_date'>, assets: Pick<EventAsset, 'kind' | 'content' | 'status'>[]): string {
  const parts = [`${e.name}, ${formatEventDate(e.event_date)}`, 'Campaign kit from The Skin & Beauty Hub', ''];
  for (const g of ['before', 'day', 'after'] as AssetGroup[]) {
    const inGroup = assets.filter((a) => ASSETS.find((x) => x.kind === a.kind)?.group === g);
    if (!inGroup.length) continue;
    parts.push(GROUP_LABELS[g].toUpperCase(), '');
    for (const a of inGroup) parts.push(`${assetLabel(a.kind)}${a.status === 'approved' ? ' (approved)' : ''}`, a.content, '');
  }
  return parts.join('\n').trim() + '\n';
}

// ---------------------------------------------------------------------------
// Shared tasks
// ---------------------------------------------------------------------------

export type Role = BusinessSummary['role'];
export type Task = {
  id: string;
  event_id: string | null;
  title: string;
  instructions: string;
  copy_text: string;
  links: string[];
  due_date: string | null;
  assignee: Role | null;
  needs_approval: boolean;
  status: 'todo' | 'done';
};

export async function fetchTasks(client: SupabaseClient, eventId: string): Promise<Task[]> {
  const { data, error } = await client
    .from('tasks')
    .select('id, event_id, title, instructions, copy_text, links, due_date, assignee, needs_approval, status')
    .eq('event_id', eventId)
    .order('created_at');
  if (error) throw error;
  return (data ?? []) as Task[];
}

export async function createTask(client: SupabaseClient, businessId: string, t: Omit<Task, 'id' | 'status'>): Promise<Task> {
  const { data, error } = await client
    .from('tasks')
    .insert({ business_id: businessId, ...t })
    .select('id, event_id, title, instructions, copy_text, links, due_date, assignee, needs_approval, status')
    .single();
  if (error) throw error;
  return data as Task;
}

export async function setTaskDone(client: SupabaseClient, id: string, done: boolean): Promise<void> {
  const { error } = await client
    .from('tasks')
    .update({ status: done ? 'done' : 'todo', done_at: done ? new Date().toISOString() : null })
    .eq('id', id);
  if (error) throw error;
}

/** What the person assigned is told to do with an asset. */
export function taskInstructions(kind: AssetKind, eventName: string): string {
  const where: Partial<Record<AssetKind, string>> = {
    instagram_captions: 'Post on Instagram with an event graphic from Branded designs.',
    story_sequence: 'Post as Instagram Stories, one slide each, with a link sticker on the last.',
    reel_scripts: 'Film a short Reel using one hook and the script.',
    facebook_event: 'Create a Facebook event and paste this as the description.',
    email_invitation: 'Send to clients who have agreed to marketing emails, from your email tool.',
    sms_invitation: 'Send to clients who have agreed to marketing texts, from your SMS tool.',
    front_of_house: 'Read before the event and keep it at the front desk.',
    run_sheet: 'Share with the team the day before.',
  };
  return `${where[kind] ?? 'Use this copy as written, or adjust it to suit.'} Event: ${eventName}. Copy is below.`;
}

import type { SupabaseClient } from '@supabase/supabase-js';
import { isoDate } from './invoices';
import type { BusinessSummary } from './onboarding';

// ---------------------------------------------------------------------------
// Trackable booking links
// ---------------------------------------------------------------------------

/** URL-safe slug for a campaign name: "December Glow!" -> "december-glow". */
export function campaignSlug(name: string): string {
  return (
    name
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'campaign'
  );
}

/**
 * The member's booking link with UTM tags, so booking platforms and analytics
 * can show which campaign a booking came from. Existing query parameters are
 * kept; existing utm_ tags are replaced. Returns null for an invalid link.
 */
export function trackedBookingLink(bookingLink: string, campaign: string, medium = 'social'): string | null {
  let url: URL;
  try {
    url = new URL(bookingLink);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  url.searchParams.set('utm_source', 'skinbeautyhub');
  url.searchParams.set('utm_medium', medium);
  url.searchParams.set('utm_campaign', campaignSlug(campaign));
  return url.toString();
}

/** "December campaign" for the month a date falls in. */
export function defaultCampaignName(today = new Date()): string {
  return `${today.toLocaleString('en', { month: 'long' })} campaign`;
}

// ---------------------------------------------------------------------------
// Bookings from campaigns
// ---------------------------------------------------------------------------

export type BookingSummary = { thisMonth: number; lastMonth: number; byCampaign: { campaign: string; bookings: number }[] };

function monthStart(d: Date, offset = 0): string {
  return isoDate(new Date(d.getFullYear(), d.getMonth() + offset, 1));
}

/** Sums check-ins for this month and last month. */
export function summariseBookings(rows: { campaign: string; checkin_date: string; bookings: number }[], today = new Date()): BookingSummary {
  const start = monthStart(today);
  const prev = monthStart(today, -1);
  const byCampaign = new Map<string, number>();
  let thisMonth = 0;
  let lastMonth = 0;
  for (const r of rows) {
    if (r.checkin_date >= start) {
      thisMonth += r.bookings;
      byCampaign.set(r.campaign, (byCampaign.get(r.campaign) ?? 0) + r.bookings);
    } else if (r.checkin_date >= prev) {
      lastMonth += r.bookings;
    }
  }
  return {
    thisMonth,
    lastMonth,
    byCampaign: [...byCampaign].map(([campaign, bookings]) => ({ campaign, bookings })).sort((a, b) => b.bookings - a.bookings),
  };
}

export async function fetchBookingSummary(client: SupabaseClient, businessId: string, today = new Date()): Promise<BookingSummary> {
  const { data, error } = await client
    .from('booking_checkins')
    .select('campaign, checkin_date, bookings')
    .eq('business_id', businessId)
    .gte('checkin_date', monthStart(today, -1));
  if (error) throw error;
  return summariseBookings((data ?? []) as { campaign: string; checkin_date: string; bookings: number }[], today);
}

export function validateCheckin(campaign: string, bookings: string): Record<string, string> {
  const e: Record<string, string> = {};
  if (!campaign.trim()) e.campaign = 'Add the campaign name, like "December campaign".';
  else if (campaign.trim().length > 80) e.campaign = 'Keep the name under 80 characters.';
  const n = Number(bookings.trim());
  if (!/^\d+$/.test(bookings.trim()) || n < 1 || n > 500) e.bookings = 'Enter a whole number from 1 to 500.';
  return e;
}

export async function recordBookings(client: SupabaseClient, businessId: string, campaign: string, bookings: number): Promise<void> {
  const { error } = await client.from('booking_checkins').insert({ business_id: businessId, campaign: campaign.trim(), bookings });
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// This week's three actions
// ---------------------------------------------------------------------------

export type WeeklyAction = {
  id: string;
  position: number;
  title: string;
  assignee: BusinessSummary['role'] | null;
  done: boolean;
};

/** The Monday of the week a date falls in, as YYYY-MM-DD. */
export function weekStart(d = new Date()): string {
  const day = (d.getDay() + 6) % 7; // Monday = 0
  return isoDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() - day));
}

export const ROLE_LABELS: Record<BusinessSummary['role'], string> = {
  owner: 'Owner',
  front_of_house: 'Front of house',
  integrator: 'Integrator',
  va: 'Virtual assistant',
};

export async function ensureWeeklyActions(client: SupabaseClient, businessId: string, today = new Date()): Promise<WeeklyAction[]> {
  const { data, error } = await client.rpc('ensure_weekly_actions', { p_business_id: businessId, p_week_start: weekStart(today) });
  if (error) throw error;
  return ((data ?? []) as WeeklyAction[]).map(({ id, position, title, assignee, done }) => ({ id, position, title, assignee, done }));
}

export async function setActionDone(client: SupabaseClient, id: string, done: boolean): Promise<void> {
  const { error } = await client
    .from('weekly_actions')
    .update({ done, done_at: done ? new Date().toISOString() : null })
    .eq('id', id);
  if (error) throw error;
}

export async function assignAction(client: SupabaseClient, id: string, assignee: BusinessSummary['role'] | null): Promise<void> {
  const { error } = await client.rpc('assign_weekly_action', { p_action_id: id, p_assignee: assignee });
  if (error) throw error;
}

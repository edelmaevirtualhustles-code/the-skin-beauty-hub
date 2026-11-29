/**
 * The Monday email: this week's 3 actions, last week's bookings from
 * campaigns, and one ready-to-send message for a client who hasn't been in.
 * Sent with Resend from admin@virtualhustles.com. Runs in a Netlify
 * scheduled function with the Supabase service role key, so it must never be
 * imported by the app.
 */
import { trackedBookingLink } from '../../src/lib/growth';

export type Recipient = {
  business_id: string;
  business_name: string;
  owner_email: string;
  booking_link: string | null;
  bookings_last_week: number;
  actions: string[];
};

export type NudgeEnv = {
  SUPABASE_URL?: string;
  EXPO_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  RESEND_API_KEY?: string;
  APP_URL?: string;
  NUDGE_FROM?: string;
};

export const DEFAULT_FROM = 'The Skin & Beauty Hub <admin@virtualhustles.com>';
export const REPLY_TO = 'admin@virtualhustles.com';

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Monday of the coming week in UTC. The job runs Sunday 21:00 UTC, which is already Monday in Australia and New Zealand. */
export function upcomingMonday(now: Date): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dow = d.getUTCDay(); // 0 Sunday
  const add = dow === 1 ? 0 : (8 - dow) % 7;
  d.setUTCDate(d.getUTCDate() + add);
  return d.toISOString().slice(0, 10);
}

export function buildNudgeEmail(r: Recipient, appUrl: string, from = DEFAULT_FROM) {
  const app = appUrl.replace(/\/+$/, '');
  const link = r.booking_link ? trackedBookingLink(r.booking_link, 'reactivation', 'email') : null;
  const message = `Hi {first name}, it’s been a little while and we’d love to see you again at ${r.business_name}. ${link ? `Book a time that suits you here: ${link}` : 'Reply to book a time that suits you.'}`;
  const bookings =
    r.bookings_last_week === 0
      ? 'No bookings were recorded from your campaigns last week. If a post or message brought someone in, add it on Home so you can see what works.'
      : `Your campaigns brought in ${r.bookings_last_week} ${r.bookings_last_week === 1 ? 'booking' : 'bookings'} last week.`;
  const subject = r.bookings_last_week > 0 ? `${r.bookings_last_week} bookings last week, and your 3 actions` : 'Your 3 marketing actions this week';

  const text = [
    `Hi ${r.business_name},`,
    '',
    bookings,
    '',
    'This week’s 3 actions:',
    ...r.actions.map((a, i) => `${i + 1}. ${a}`),
    '',
    'A message for a client you haven’t seen in a while (copy, personalise, send):',
    message,
    '',
    `Open your hub: ${app}/home`,
    '',
    `Don’t want this email? Switch it off in Brand settings: ${app}/settings`,
    'Questions? Reply to this email. We reply within 24 to 48 hours.',
  ].join('\n');

  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#F8F3F4;font-family:Poppins,Arial,sans-serif;color:#000">
<div style="max-width:560px;margin:0 auto;padding:24px">
<div style="background:#fff;border:1px solid #E6DADF;border-radius:12px;padding:24px">
<p style="margin:0 0 4px;font-size:13px;letter-spacing:1px;text-transform:uppercase;color:#650D28;font-weight:600">Your week</p>
<h1 style="margin:0 0 16px;font-family:'Libre Baskerville',Georgia,serif;font-size:24px;color:#650D28">Hi ${esc(r.business_name)}</h1>
<p style="margin:0 0 20px;font-size:16px;line-height:1.6">${esc(bookings)}</p>
<h2 style="margin:0 0 8px;font-family:'Libre Baskerville',Georgia,serif;font-size:18px">This week’s 3 actions</h2>
<ol style="margin:0 0 20px;padding-left:20px;font-size:16px;line-height:1.6">${r.actions.map((a) => `<li>${esc(a)}</li>`).join('')}</ol>
<h2 style="margin:0 0 8px;font-family:'Libre Baskerville',Georgia,serif;font-size:18px">A message for a client you haven’t seen</h2>
<p style="margin:0 0 20px;padding:12px;background:#F8F8F8;border-radius:8px;font-size:15px;line-height:1.6">${esc(message)}</p>
<p style="margin:0 0 8px"><a href="${esc(app)}/home" style="display:inline-block;background:#650D28;color:#fff;text-decoration:none;padding:12px 20px;border-radius:999px;font-weight:500">Open your hub</a></p>
</div>
<p style="font-size:13px;line-height:1.5;color:#000;margin:16px 0 0">Questions? Reply to this email. We reply within 24 to 48 hours.<br>
Don’t want this email? <a href="${esc(app)}/settings" style="color:#650D28">Switch it off in Brand settings</a>.</p>
</div></body></html>`;

  return {
    from,
    to: [r.owner_email],
    reply_to: REPLY_TO,
    subject,
    html,
    text,
    headers: { 'List-Unsubscribe': `<mailto:${REPLY_TO}?subject=unsubscribe>, <${app}/settings>` },
    tags: [{ name: 'type', value: 'weekly_nudge' }],
  };
}

type Fetch = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  text(): Promise<string>;
}>;

/** Fetches recipients, sends in batches of up to 100 through Resend, and records each send. */
export async function runWeeklyNudge(env: NudgeEnv, fetchFn: Fetch, now = new Date()) {
  const supabaseUrl = (env.SUPABASE_URL ?? env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/+$/, '');
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const resendKey = env.RESEND_API_KEY;
  const appUrl = env.APP_URL;
  const missing = [
    !supabaseUrl && 'SUPABASE_URL',
    !key && 'SUPABASE_SERVICE_ROLE_KEY',
    !resendKey && 'RESEND_API_KEY',
    !appUrl && 'APP_URL',
  ].filter(Boolean);
  if (missing.length) return { ok: false as const, error: `Missing environment variables: ${missing.join(', ')}`, sent: 0 };

  const week = upcomingMonday(now);
  const db = { apikey: key!, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  const res = await fetchFn(`${supabaseUrl}/rest/v1/rpc/weekly_nudge_recipients`, {
    method: 'POST',
    headers: db,
    body: JSON.stringify({ p_week_start: week }),
  });
  if (!res.ok) return { ok: false as const, error: `Could not load recipients (${res.status})`, sent: 0 };
  const recipients = (await res.json()) as Recipient[];

  let sent = 0;
  const failures: string[] = [];
  for (let i = 0; i < recipients.length; i += 100) {
    const chunk = recipients.slice(i, i + 100);
    const mail = await fetchFn('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `weekly-nudge-${week}-${i}`,
      },
      body: JSON.stringify(chunk.map((r) => buildNudgeEmail(r, appUrl!, env.NUDGE_FROM || DEFAULT_FROM))),
    });
    if (!mail.ok) {
      failures.push(`Resend batch ${i / 100 + 1} failed (${mail.status}): ${(await mail.text()).slice(0, 200)}`);
      continue;
    }
    const log = await fetchFn(`${supabaseUrl}/rest/v1/nudge_sends`, {
      method: 'POST',
      headers: { ...db, Prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify(chunk.map((r) => ({ business_id: r.business_id, week_start: week }))),
    });
    if (!log.ok) failures.push(`Sent batch ${i / 100 + 1} but could not record it (${log.status})`);
    sent += chunk.length;
  }
  return { ok: failures.length === 0, week, sent, recipients: recipients.length, failures };
}

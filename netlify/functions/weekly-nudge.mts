// Netlify scheduled function: the Monday email to every business owner.
// Runs Sunday 21:00 UTC (Monday morning in Australia and New Zealand).
// Needs SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY and APP_URL in the Netlify
// dashboard. They are never committed and never use an EXPO_PUBLIC_ prefix.
import { runWeeklyNudge } from '../lib/weeklyNudge';

export default async () => {
  const result = await runWeeklyNudge(process.env, fetch as never);
  console.log(JSON.stringify(result));
  return new Response(JSON.stringify(result), { status: result.ok ? 200 : 500, headers: { 'Content-Type': 'application/json' } });
};

export const config = { schedule: '0 21 * * 0' };

/**
 * The AI writer: rewrites one campaign kit asset in the business's voice, with
 * the aesthetics safeguards in the instructions and checked again afterwards.
 * Runs in a Netlify Function. The signed-in member's own Supabase token is
 * used for every database call, so Row Level Security still applies; the
 * Anthropic key never reaches the app.
 */
import Anthropic from '@anthropic-ai/sdk';
import { ASSETS, type AssetKind, CATEGORIES, type EventCategory, safeguardIssues } from '../../src/lib/events';

export type AiEnv = {
  SUPABASE_URL?: string;
  EXPO_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  EXPO_PUBLIC_SUPABASE_ANON_KEY?: string;
  ANTHROPIC_API_KEY?: string;
};

export const MODEL = 'claude-opus-5-5';

type Fetch = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** The part of the Anthropic client this module uses, so tests can stand in for it. */
export type Writer = {
  beta: { messages: { create: (params: Anthropic.Beta.MessageCreateParamsNonStreaming) => Promise<Anthropic.Beta.BetaMessage> } };
};

export type AiResult = { status: number; body: Record<string, unknown> };

const json = (status: number, body: Record<string, unknown>): AiResult => ({ status, body });

function config(env: AiEnv) {
  return {
    url: (env.SUPABASE_URL ?? env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/+$/, ''),
    anon: env.SUPABASE_ANON_KEY ?? env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
    key: env.ANTHROPIC_API_KEY ?? '',
  };
}

/** Whether the app should offer AI rewrites at all. */
export function aiReady(env: AiEnv): boolean {
  const c = config(env);
  return Boolean(c.url && c.anon && c.key);
}

export const SYSTEM_PROMPT = `You write marketing copy for skin clinics, aesthetics clinics, beauty salons and solo beauty therapists. You are rewriting one piece of an event campaign kit so it sounds like the business and is ready to copy and paste.

Rules you always follow:
- Never promote cosmetic injections (anti-wrinkle injections, dermal or lip fillers, or any injectable). If the draft mentions them, steer the copy to skin consultations, skincare education or non-injectable treatments instead.
- No guaranteed or exaggerated results, no "risk-free", "painless", "permanent" or "miracle" claims, no invented testimonials, and no before-and-after claims.
- Treatment recommendations come from a qualified professional at a consultation, so say that where it fits rather than promising outcomes.
- If a creator or influencer collaboration is paid or gifted, keep a clear note that it must be labelled as an ad or gifted.
- Keep every link, date, time, price and placeholder such as {first name} exactly as given. Do not add facts, prices, statistics or links that are not in the draft or the event details.
- Keep the same format as the draft (lines, numbering, labels such as "Subject:" or "Slide 1:"), and keep SMS messages short with the opt-out line.
- Write in plain, warm British or Australian English unless the business is in the United States or Canada.
- Reply with the rewritten copy only, with no introduction or notes.`;

type EventRow = {
  id: string;
  business_id: string;
  category: EventCategory;
  name: string;
  event_date: string;
  start_time: string;
  location: string;
  audience: string;
  offer: string;
  services: string[];
};

/** Handles GET (status) and POST (rewrite) for /api/ai-generate. */
export async function handleAiGenerate(
  req: { method: string; authorization: string | null; body: unknown },
  env: AiEnv,
  fetchFn: Fetch,
  makeWriter: (apiKey: string) => Writer = (apiKey) => new Anthropic({ apiKey }),
): Promise<AiResult> {
  if (req.method === 'GET') return json(200, { ready: aiReady(env) });
  if (req.method !== 'POST') return json(405, { error: 'Use GET or POST.' });
  if (!aiReady(env)) return json(503, { error: 'AI writing is not set up yet.' });
  const c = config(env);

  const token = req.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return json(401, { error: 'Sign in again to use AI writing.' });

  const b = (req.body ?? {}) as Record<string, unknown>;
  const kind = b.kind as AssetKind;
  const current = typeof b.current === 'string' ? b.current : '';
  const businessId = typeof b.business_id === 'string' ? b.business_id : '';
  const eventId = typeof b.event_id === 'string' ? b.event_id : '';
  const asset = ASSETS.find((a) => a.kind === kind);
  const uuid = /^[0-9a-f-]{36}$/i;
  if (!asset || !uuid.test(businessId) || !uuid.test(eventId) || !current.trim() || current.length > 6000) {
    return json(400, { error: 'Something was missing from that request. Refresh and try again.' });
  }

  const db = { apikey: c.anon, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  // 1. The daily cap, which also checks the caller is the owner or an integrator.
  const claim = await fetchFn(`${c.url}/rest/v1/rpc/claim_ai_generation`, { method: 'POST', headers: db, body: JSON.stringify({ p_business_id: businessId }) });
  if (claim.status === 401) return json(401, { error: 'Sign in again to use AI writing.' });
  if (!claim.ok) return json(403, { error: 'Only the owner or a marketing integrator can use AI writing.' });
  const remaining = Number(await claim.json());
  if (remaining < 0) return json(429, { error: 'You have used today’s 40 AI rewrites. You can still edit the copy yourself.' });

  // 2. The event and business, read as the member (RLS applies).
  const eventRes = await fetchFn(
    `${c.url}/rest/v1/events?id=eq.${eventId}&business_id=eq.${businessId}&select=id,business_id,category,name,event_date,start_time,location,audience,offer,services`,
    { headers: db },
  );
  const events = eventRes.ok ? ((await eventRes.json()) as EventRow[]) : [];
  const event = events[0];
  if (!event) return json(404, { error: 'We could not find that event.' });
  const bizRes = await fetchFn(`${c.url}/rest/v1/businesses?id=eq.${businessId}&select=name,country,business_type,business_profile(brand_voice)`, { headers: db });
  const biz = bizRes.ok ? ((await bizRes.json()) as { name: string; country: string; business_type: string; business_profile: { brand_voice: string[] } | null }[])[0] : undefined;
  if (!biz) return json(404, { error: 'We could not find your business.' });

  // 3. Ask Claude for the rewrite.
  const details = [
    `Business: ${biz.name} (${biz.business_type.replace('_', ' ')}, country ${biz.country})`,
    `Brand voice: ${biz.business_profile?.brand_voice?.join(', ') || 'warm and professional'}`,
    `Event: ${event.name}, a ${CATEGORIES[event.category].name.toLowerCase()} (${CATEGORIES[event.category].objective.toLowerCase()})`,
    `Date: ${event.event_date}${event.start_time ? ` at ${event.start_time}` : ''}`,
    event.location ? `Location: ${event.location}` : null,
    event.audience ? `Audience: ${event.audience}` : null,
    event.offer ? `Offer: ${event.offer}` : null,
    event.services.length ? `Services or topics: ${event.services.join(', ')}` : null,
  ].filter(Boolean).join('\n');

  let message: Anthropic.Beta.BetaMessage;
  try {
    message = await makeWriter(c.key).beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: `<event_details>\n${details}\n</event_details>\n\n<asset>${asset.label}</asset>\n\n<draft>\n${current}\n</draft>\n\nRewrite the draft so it is more engaging and sounds like this business, following your rules.`,
        },
      ],
    });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return json(503, { error: 'AI writing is busy right now. Try again in a minute.' });
    if (err instanceof Anthropic.APIError) return json(502, { error: 'AI writing is not available right now. Try again soon.' });
    throw err;
  }
  if (message.stop_reason === 'refusal') return json(422, { error: 'AI writing could not rewrite this one. Edit it yourself instead.' });

  const content = message.content
    .map((block) => (block.type === 'text' ? block.text : ''))
    .join('')
    .trim()
    .slice(0, 6000);
  if (!content) return json(502, { error: 'AI writing returned nothing. Try again.' });
  return json(200, { content, issues: safeguardIssues(content), remaining });
}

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
  if (typeof b.tool === 'string') return handleTool(b, c, token, fetchFn, makeWriter);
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
  const biz = await fetchBusiness(c, db, businessId, fetchFn);
  if (!biz) return json(404, { error: 'We could not find your business.' });

  // 3. Ask Claude for the rewrite.
  const details = [
    `Business: ${biz.name} (${biz.business_type.replace('_', ' ')}, country ${biz.country})`,
    ...voiceLines(biz),
    `Event: ${event.name}, a ${CATEGORIES[event.category].name.toLowerCase()} (${CATEGORIES[event.category].objective.toLowerCase()})`,
    `Date: ${event.event_date}${event.start_time ? ` at ${event.start_time}` : ''}`,
    event.location ? `Location: ${event.location}` : null,
    event.audience ? `Audience: ${event.audience}` : null,
    event.offer ? `Offer: ${event.offer}` : null,
    event.services.length ? `Services or topics: ${event.services.join(', ')}` : null,
  ].filter(Boolean).join('\n');

  const written = await write(
    makeWriter(c.key),
    SYSTEM_PROMPT,
    `<event_details>\n${details}\n</event_details>\n\n<asset>${asset.label}</asset>\n\n<draft>\n${current}\n</draft>\n\nRewrite the draft so it is more engaging and sounds like this business, following your rules.`,
  );
  if ('error' in written) return written.error;
  const content = written.text.slice(0, 6000);
  return json(200, { content, issues: safeguardIssues(content), remaining });
}

type Business = {
  name: string;
  country: string;
  business_type: string;
  business_profile: { brand_voice: string[]; voice_guide?: string; voice_samples?: string[]; instagram_handle?: string; offers_injectables?: boolean } | null;
};

async function fetchBusiness(c: ReturnType<typeof config>, db: Record<string, string>, businessId: string, fetchFn: Fetch): Promise<Business | undefined> {
  const res = await fetchFn(
    `${c.url}/rest/v1/businesses?id=eq.${businessId}&select=name,country,business_type,business_profile(brand_voice,voice_guide,voice_samples,instagram_handle,offers_injectables)`,
    { headers: db },
  );
  return res.ok ? ((await res.json()) as Business[])[0] : undefined;
}

function voiceLines(biz: Business): string[] {
  const p = biz.business_profile;
  return [
    `Brand voice: ${p?.brand_voice?.join(', ') || 'warm and professional'}`,
    p?.voice_guide?.trim() ? `Voice profile, written by the business:\n${p.voice_guide.trim()}` : '',
    p?.voice_samples?.length ? `Samples of their own writing:\n${p.voice_samples.map((s, i) => `${i + 1}. ${s}`).join('\n')}` : '',
    p?.offers_injectables ? 'The business offers injectables, but this content must never mention or promote them.' : '',
  ].filter(Boolean);
}

async function write(writer: Writer, system: string, prompt: string): Promise<{ text: string } | { error: AiResult }> {
  let message: Anthropic.Beta.BetaMessage;
  try {
    message = await writer.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system,
      messages: [{ role: 'user', content: prompt }],
    });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return { error: json(503, { error: 'AI writing is busy right now. Try again in a minute.' }) };
    if (err instanceof Anthropic.APIError) return { error: json(502, { error: 'AI writing is not available right now. Try again soon.' }) };
    throw err;
  }
  if (message.stop_reason === 'refusal') return { error: json(422, { error: 'AI writing could not write this one. Try different wording, or write it yourself.' }) };
  const text = message.content
    .map((block) => (block.type === 'text' ? block.text : ''))
    .join('')
    .trim();
  if (!text) return { error: json(502, { error: 'AI writing returned nothing. Try again.' }) };
  return { text };
}

// ---------------------------------------------------------------------------
// Instagram tools and the carousel writer
// ---------------------------------------------------------------------------

export const TOOLS = {
  reel: 'Write an Instagram Reel from the idea below. Start with exactly three hook options, one per line, labelled "Hook 1:", "Hook 2:" and "Hook 3:", each 12 words or fewer. Then "Script:" with the spoken lines, "On screen:" with the text on screen for each beat, and "Timing:" with seconds per beat. Keep it under 45 seconds. If a result or number is needed that is not given, leave a blank like [number] instead of inventing one.',
  caption: 'Write an Instagram caption for the post described below. The first line is a hook under 125 characters. Short lines. End with one clear next step, such as booking through the link in bio. Add 3 to 5 relevant hashtags on the last line.',
  human: 'Rewrite the text below so it sounds like a real person at this business wrote it, not AI. Remove clichés such as "unlock", "elevate", "dive into", "game-changer", "in today\'s world", em dashes, and strings of three adjectives. Keep the meaning, format, links, prices and placeholders.',
  plan: 'Plan this week\'s Instagram posts from the notes below: 4 or 5 posts. For each, give the day, the format (reel, carousel, photo or story), the idea in one line, and a suggested posting time. Add one line suggesting 10 minutes a day commenting on local accounts the business follows (do not name any accounts).',
  profile: 'Rewrite this Instagram bio. Give three numbered options, each under 150 characters, that say what the business does, who it is for, where it is, and how to book.',
  reply: 'Draft a short, warm reply to each comment below, numbered to match. Never give medical or treatment advice in a comment: for anything personal, invite them to a consultation or to send a message.',
  review: 'Below are last month\'s post results that the member typed in. Say what worked best and why, what to make more of, and give three ideas for next month. Use only the numbers given and never invent any.',
  carousel: 'Write an 8-slide Instagram carousel about the topic below, following the recipe: slide 1 cover (a short label in lowercase brackets and a hook of 12 words or fewer), slide 2 "why this matters" (one number in the stat field only if the member gave one, otherwise leave stat empty, and one sentence), slides 3 to 6 steps (short headline and body of up to 40 words), slide 7 proof (describe the kind of real result or photo to add, in [square brackets]), slide 8 call to action (for example "Comment GLOW" and what happens next). Then a caption. Reply with JSON only, no other text, in this shape: {"slides":[{"kind":"cover|stat|step|proof|cta","label":"","headline":"","body":"","stat":""}],"caption":""}',
} as const;
export type Tool = keyof typeof TOOLS;

const KINDS = ['cover', 'stat', 'step', 'proof', 'cta'];

/** Parses and checks the carousel JSON. Returns null when it is not usable. */
export function parseCarousel(text: string): { slides: { kind: string; label: string; headline: string; body: string; stat: string }[]; caption: string } | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const raw = JSON.parse(text.slice(start, end + 1)) as { slides?: unknown; caption?: unknown };
    if (!Array.isArray(raw.slides) || raw.slides.length < 2 || raw.slides.length > 10) return null;
    const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
    const slides = raw.slides.map((x) => {
      const o = (x ?? {}) as Record<string, unknown>;
      return { kind: KINDS.includes(o.kind as string) ? (o.kind as string) : 'step', label: str(o.label, 40), headline: str(o.headline, 140), body: str(o.body, 400), stat: str(o.stat, 12) };
    });
    return { slides, caption: str(raw.caption, 2200) };
  } catch {
    return null;
  }
}

async function handleTool(
  b: Record<string, unknown>,
  c: ReturnType<typeof config>,
  token: string,
  fetchFn: Fetch,
  makeWriter: (apiKey: string) => Writer,
): Promise<AiResult> {
  const tool = b.tool as Tool;
  const input = typeof b.input === 'string' ? b.input : '';
  const businessId = typeof b.business_id === 'string' ? b.business_id : '';
  if (!(tool in TOOLS) || !/^[0-9a-f-]{36}$/i.test(businessId) || !input.trim() || input.length > 4000) {
    return json(400, { error: 'Something was missing from that request. Refresh and try again.' });
  }
  const db = { apikey: c.anon, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const claim = await fetchFn(`${c.url}/rest/v1/rpc/claim_ai_generation`, { method: 'POST', headers: db, body: JSON.stringify({ p_business_id: businessId }) });
  if (claim.status === 401) return json(401, { error: 'Sign in again to use AI writing.' });
  if (!claim.ok) return json(403, { error: 'Only the owner or a marketing integrator can use AI writing.' });
  const remaining = Number(await claim.json());
  if (remaining < 0) return json(429, { error: 'You have used today’s 40 AI rewrites. You can still edit the copy yourself.' });

  const biz = await fetchBusiness(c, db, businessId, fetchFn);
  if (!biz) return json(404, { error: 'We could not find your business.' });
  const details = [
    `Business: ${biz.name} (${biz.business_type.replace('_', ' ')}, country ${biz.country})`,
    biz.business_profile?.instagram_handle ? `Instagram: @${biz.business_profile.instagram_handle}` : '',
    ...voiceLines(biz),
  ]
    .filter(Boolean)
    .join('\n');
  const written = await write(
    makeWriter(c.key),
    SYSTEM_PROMPT.replace('You are rewriting one piece of an event campaign kit so it sounds like the business and is ready to copy and paste.', 'You write Instagram content for this business so it sounds like them and is ready to copy and paste.'),
    `<business>\n${details}\n</business>\n\n<task>${TOOLS[tool]}</task>\n\n<input>\n${input}\n</input>`,
  );
  if ('error' in written) return written.error;
  if (tool === 'carousel') {
    const parsed = parseCarousel(written.text);
    if (!parsed) return json(502, { error: 'AI writing returned something we could not use. Try again.' });
    const all = [parsed.caption, ...parsed.slides.flatMap((s) => [s.label, s.headline, s.body, s.stat])].join('\n');
    return json(200, { content: written.text.slice(0, 12000), slides: parsed.slides, caption: parsed.caption, issues: safeguardIssues(all), remaining });
  }
  const content = written.text.slice(0, 12000);
  return json(200, { content, issues: safeguardIssues(content), remaining });
}

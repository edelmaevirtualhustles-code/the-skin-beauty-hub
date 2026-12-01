/**
 * Instagram writing tools that work without any connection to Instagram:
 * hook scoring, the caption check, the profile check and the voice profile.
 * The AI tools (reel scripts, captions, "sound human" and more) go through
 * /api/ai-generate (see ai.ts) and only show when it is set up.
 *
 * Inspired by the jobs in the Instagram Agent Skill workflow; built from
 * scratch for the Hub. It writes, the member posts.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { safeguardIssues } from './events';

export type Check = { ok: boolean; text: string };

const wordsOf = (s: string) => s.trim().split(/\s+/).filter(Boolean);

const HYPE = /\b(amazing|ultimate|best ever|game[- ]?changer|hack|crush it|insane|unbelievable|life[- ]?changing)\b/i;
const CURIOSITY = /\b(why|how|mistakes?|stop|never|nobody|before you|what (no one|nobody)|the one|secrets?|truth|actually|wish i)\b|\?$/i;
const TOPIC = /\b(skin|facials?|brows?|lashes|glow|acne|pores?|routine|spf|sunscreen|lines|hydration|redness|pigmentation|nails?|hair|clients?|treatments?|peels?|led|wax(ing)?|tan)\b/i;

/** Scores a reel or carousel hook out of 100, with the reasons. A guide, not a promise. */
export function scoreHook(hook: string): { score: number; checks: Check[] } {
  const h = hook.trim();
  const n = wordsOf(h).length;
  const checks: { ok: boolean; points: number; text: string }[] = [
    { ok: n > 0 && n <= 12, points: 20, text: n <= 12 ? 'Short enough to read in two seconds' : `Shorten it: ${n} words, aim for 12 or fewer` },
    { ok: /\d/.test(h), points: 15, text: /\d/.test(h) ? 'Has a specific number' : 'Add a specific number or detail' },
    { ok: /\b(you|your|you're|you’re)\b/i.test(h), points: 15, text: /\byou/i.test(h) ? 'Talks to the viewer' : 'Talk to the viewer with "you"' },
    { ok: CURIOSITY.test(h), points: 20, text: CURIOSITY.test(h) ? 'Makes people want the answer' : 'Open a question or a mistake people want answered' },
    { ok: TOPIC.test(h), points: 15, text: TOPIC.test(h) ? 'Names the skin or beauty topic' : 'Name the topic, like skin, brows or your routine' },
    {
      ok: !HYPE.test(h) && safeguardIssues(h).length === 0,
      points: 15,
      text: HYPE.test(h) || safeguardIssues(h).length ? 'Drop the hype or risky claim' : 'No hype or risky claims',
    },
  ];
  const score = h ? checks.reduce((t, c) => t + (c.ok ? c.points : 0), 0) : 0;
  return { score, checks: checks.map(({ ok, text }) => ({ ok, text })) };
}

/** What people see before "more" in the feed: the first line, cut at about 125 characters. */
export function beforeMore(caption: string): string {
  const first = caption.trim().split('\n')[0] ?? '';
  return first.length > 125 ? `${first.slice(0, 125).replace(/\s+\S*$/, '')}…` : first;
}

export function captionCheck(caption: string): { preview: string; hashtags: number; checks: Check[]; issues: string[] } {
  const c = caption.trim();
  const hashtags = (c.match(/#[\p{L}\p{N}_]+/gu) ?? []).length;
  const mentions = (c.match(/@[\w.]+/g) ?? []).length;
  const cta = /\b(book|link in (my |our )?bio|comment|dm|message us|save this|share|tap|call|reply)\b/i.test(c);
  const first = beforeMore(c);
  return {
    preview: first,
    hashtags,
    issues: safeguardIssues(c),
    checks: [
      { ok: c.length > 0 && c.length <= 2200, text: c.length > 2200 ? `Too long: ${c.length} of 2,200 characters` : `${c.length} of 2,200 characters` },
      { ok: hashtags <= 30, text: hashtags > 30 ? `${hashtags} hashtags. Instagram allows 30` : `${hashtags} hashtags (3 to 5 well-chosen ones work best)` },
      { ok: mentions <= 20, text: mentions > 20 ? `${mentions} tags. Instagram allows 20` : 'Tags within the limit' },
      { ok: first.length >= 20 && !first.startsWith('#'), text: first.length >= 20 ? 'The first line gives people a reason to tap "more"' : 'Make the first line a hook, not a hashtag or a greeting' },
      { ok: cta, text: cta ? 'Ends with something to do' : 'Add a next step, like "Book through the link in our bio"' },
    ],
  };
}

/** Scores an Instagram bio out of 100 with fixes. */
export function profileCheck(p: { bio: string; link: string; location: string }): { score: number; checks: Check[] } {
  const bio = p.bio.trim();
  const checks = [
    { ok: bio.length > 0 && bio.length <= 150, points: 15, text: bio.length > 150 ? `${bio.length} characters. Instagram allows 150` : 'Fits in 150 characters' },
    { ok: TOPIC.test(bio), points: 25, text: TOPIC.test(bio) ? 'Says what you do' : 'Say what you do, like "Skin clinic" or "Brow and lash studio"' },
    {
      ok: Boolean(p.location.trim()) && bio.toLowerCase().includes(p.location.trim().toLowerCase()),
      points: 20,
      text: p.location.trim() && bio.toLowerCase().includes(p.location.trim().toLowerCase()) ? 'Says where you are' : 'Add your suburb or town so local people know you are near',
    },
    { ok: /\b(book|appointments?|consult|dm|message|enquir|link below|tap)\b/i.test(bio), points: 20, text: 'Tells people how to book' },
    { ok: /^https?:\/\/\S+$/.test(p.link.trim()), points: 15, text: /^https?:\/\/\S+$/.test(p.link.trim()) ? 'Has a booking link' : 'Add your booking link to your profile' },
    { ok: !HYPE.test(bio) && safeguardIssues(bio).length === 0, points: 5, text: 'No hype or risky claims' },
  ];
  checks[3]!.text = checks[3]!.ok ? 'Tells people how to book' : 'Tell people how to book, like "Book below"';
  const score = bio ? checks.reduce((t, c) => t + (c.ok ? c.points : 0), 0) : 0;
  return { score, checks: checks.map(({ ok, text }) => ({ ok, text })) };
}

const STOP = new Set(
  'a an and are as at be but by for from has have i in is it its it’s just my of on or our so that the their them they this to up we with you your yours me us was were will can do get got all more out about not no yes if then than when what which who how'.split(' '),
);

/** The words a business uses most in its own writing (for the voice profile). */
export function favouriteWords(samples: string[], limit = 8): string[] {
  const counts = new Map<string, number>();
  for (const w of samples.join(' ').toLowerCase().match(/[\p{L}’']{3,}/gu) ?? []) {
    if (STOP.has(w)) continue;
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  return [...counts.entries()]
    .filter(([, n]) => n > 1)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([w]) => w);
}

/** A first voice profile from onboarding answers and samples, for the member to edit. */
export function draftVoiceGuide(input: { businessName: string; businessType: string; voiceWords: string[]; samples: string[] }): string {
  const fav = favouriteWords(input.samples);
  const emoji = input.samples.some((s) => /\p{Extended_Pictographic}/u.test(s));
  return [
    `How ${input.businessName} sounds: ${input.voiceWords.filter(Boolean).join(', ') || 'warm, clear and professional'}.`,
    `Who we talk to: [describe your ideal client, for example women 30 to 50 near you who want calm, healthy skin].`,
    fav.length ? `Words we use: ${fav.join(', ')}.` : 'Words we use: [add a few words you say all the time].',
    'Words we never say: guaranteed, miracle, risk-free, painless, permanent, cheap, hack.',
    `How we write: short lines, one idea per line, plain words${emoji ? ', one emoji at most' : ', no emojis'}, and a clear next step at the end.`,
    `We are a ${input.businessType.replace('_', ' ')}: recommendations come from a consultation, and we never promise results.`,
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Saved drafts
// ---------------------------------------------------------------------------

export type DraftKind = 'reel' | 'caption' | 'human' | 'plan' | 'profile' | 'reply' | 'review' | 'hook';
export type IgDraft = { id: string; kind: DraftKind; title: string; input: string; output: string; meta: Record<string, unknown>; created_at: string };

export async function fetchDrafts(client: SupabaseClient, businessId: string): Promise<IgDraft[]> {
  const { data, error } = await client
    .from('ig_drafts')
    .select('id, kind, title, input, output, meta, created_at')
    .eq('business_id', businessId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []) as IgDraft[];
}

export async function saveDraft(client: SupabaseClient, businessId: string, d: { kind: DraftKind; title: string; input: string; output: string; meta?: Record<string, unknown> }): Promise<IgDraft> {
  const { data, error } = await client
    .from('ig_drafts')
    .insert({ business_id: businessId, kind: d.kind, title: d.title.trim().slice(0, 120) || 'Untitled', input: d.input.slice(0, 6000), output: d.output.slice(0, 12000), meta: d.meta ?? {} })
    .select('id, kind, title, input, output, meta, created_at')
    .single();
  if (error) throw error;
  return data as IgDraft;
}

export async function deleteDraft(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from('ig_drafts').delete().eq('id', id);
  if (error) throw error;
}

export type InstagramProfile = { instagram_handle: string; voice_guide: string; voice_samples: string[] };

export function validateHandle(h: string): string | null {
  const v = h.trim().replace(/^@/, '');
  if (!v) return null;
  return /^[A-Za-z0-9._]{1,30}$/.test(v) ? null : 'Use letters, numbers, full stops and underscores only, like glow.studio';
}

export async function saveInstagramProfile(client: SupabaseClient, businessId: string, p: InstagramProfile): Promise<void> {
  const { error } = await client.rpc('save_instagram_profile', {
    p_business_id: businessId,
    p_handle: p.instagram_handle.trim().replace(/^@/, ''),
    p_voice_guide: p.voice_guide,
    p_voice_samples: p.voice_samples,
  });
  if (error) throw error;
}

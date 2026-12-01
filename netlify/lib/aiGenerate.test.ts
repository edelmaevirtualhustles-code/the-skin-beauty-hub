import Anthropic from '@anthropic-ai/sdk';
import { aiReady, handleAiGenerate, MODEL, parseCarousel, type Writer } from './aiGenerate';

const env = {
  SUPABASE_URL: 'https://db.example.supabase.co/',
  SUPABASE_ANON_KEY: 'anon',
  ANTHROPIC_API_KEY: 'sk-test',
};
const BIZ = '11111111-1111-4111-8111-111111111111';
const EVT = '22222222-2222-4222-8222-222222222222';
const body = { business_id: BIZ, event_id: EVT, kind: 'announcement', current: 'You are invited to our skin evening.' };
const post = (b: unknown = body, authorization: string | null = 'Bearer user-token') => ({ method: 'POST', authorization, body: b });

function reply(json: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => json };
}

const eventRow = { id: EVT, business_id: BIZ, category: 'consultation_day', name: 'Skin Day', event_date: '2027-04-15', start_time: '10:00', location: '', audience: '', offer: '', services: ['Peel'] };
const bizRow = { name: 'Rose Clinic', country: 'AU', business_type: 'clinic', business_profile: { brand_voice: ['warm', 'calm', 'expert'] } };

function db(remaining = 39) {
  return jest.fn(async (url: string) => {
    if (url.includes('/rpc/claim_ai_generation')) return reply(remaining);
    if (url.includes('/rest/v1/events')) return reply([eventRow]);
    if (url.includes('/rest/v1/businesses')) return reply([bizRow]);
    return reply({}, false, 404);
  });
}

function writer(message: Partial<Anthropic.Beta.BetaMessage> | Error) {
  const create = jest.fn(async () => {
    if (message instanceof Error) throw message;
    return { stop_reason: 'end_turn', content: [], ...message } as Anthropic.Beta.BetaMessage;
  });
  return { create, make: (): Writer => ({ beta: { messages: { create } } }) };
}

describe('ai-generate', () => {
  test('GET says whether it is set up', async () => {
    expect(await handleAiGenerate({ method: 'GET', authorization: null, body: null }, env, db())).toEqual({ status: 200, body: { ready: true } });
    expect(aiReady({ ...env, ANTHROPIC_API_KEY: '' })).toBe(false);
  });

  test('refuses without a key, a sign-in or a valid request', async () => {
    expect((await handleAiGenerate(post(), { ...env, ANTHROPIC_API_KEY: undefined }, db())).status).toBe(503);
    expect((await handleAiGenerate(post(body, null), env, db())).status).toBe(401);
    expect((await handleAiGenerate(post({ ...body, kind: 'nope' }), env, db())).status).toBe(400);
    expect((await handleAiGenerate(post({ ...body, event_id: '../x' }), env, db())).status).toBe(400);
    expect((await handleAiGenerate({ method: 'DELETE', authorization: null, body: null }, env, db())).status).toBe(405);
  });

  test('only owners and integrators, within the daily cap', async () => {
    const denied = jest.fn(async () => reply({ message: 'not allowed' }, false, 400));
    expect((await handleAiGenerate(post(), env, denied)).status).toBe(403);
    const w = writer({});
    const capped = await handleAiGenerate(post(), env, db(-1), w.make);
    expect(capped.status).toBe(429);
    expect(w.create).not.toHaveBeenCalled();
  });

  test('rewrites with the member’s own token and checks the result again', async () => {
    const fetchFn = db(12);
    const w = writer({ content: [{ type: 'text', text: 'Book a guaranteed glow at Skin Day.', citations: null }] as never });
    const res = await handleAiGenerate(post(), env, fetchFn, w.make);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ content: 'Book a guaranteed glow at Skin Day.', remaining: 12 });
    expect((res.body.issues as string[])[0]).toMatch(/guarantees/);
    for (const call of fetchFn.mock.calls as unknown as [string, { headers: Record<string, string> }][]) {
      expect(call[0].startsWith('https://db.example.supabase.co/rest/v1/')).toBe(true);
      expect(call[1].headers.Authorization).toBe('Bearer user-token');
    }
    const params = (w.create.mock.calls as unknown as [Anthropic.Beta.MessageCreateParamsNonStreaming][])[0]![0];
    expect(params.model).toBe(MODEL);
    expect(params.system).toMatch(/Never promote cosmetic injections/);
    const prompt = params.messages[0]!.content as string;
    expect(prompt).toContain('Rose Clinic');
    expect(prompt).toContain('warm, calm, expert');
    expect(prompt).toContain('Services or topics: Peel');
  });

  test('a refusal or an API error becomes a plain message', async () => {
    expect((await handleAiGenerate(post(), env, db(), writer({ stop_reason: 'refusal' }).make)).status).toBe(422);
    const apiError = new Anthropic.APIError(500, { type: 'error' }, 'boom', new Headers());
    expect((await handleAiGenerate(post(), env, db(), writer(apiError).make)).status).toBe(502);
  });

  test('an event the member cannot see is not found', async () => {
    const fetchFn = jest.fn(async (url: string) => (url.includes('claim_ai') ? reply(5) : reply([])));
    expect((await handleAiGenerate(post(), env, fetchFn, writer({}).make)).status).toBe(404);
  });

  describe('Instagram tools', () => {
    const toolBody = (tool: string, input = 'Why your skin feels tight after cleansing') => ({ business_id: BIZ, tool, input });

    test('refuses an unknown tool or an empty or very long input', async () => {
      expect((await handleAiGenerate(post(toolBody('nope')), env, db())).status).toBe(400);
      expect((await handleAiGenerate(post(toolBody('reel', '  ')), env, db())).status).toBe(400);
      expect((await handleAiGenerate(post(toolBody('reel', 'x'.repeat(4001))), env, db())).status).toBe(400);
      expect((await handleAiGenerate(post({ ...toolBody('reel'), business_id: 'x' }), env, db())).status).toBe(400);
    });

    test('writes a reel in the business voice', async () => {
      const w = writer({ content: [{ type: 'text', text: 'Hook 1: Stop scrubbing your skin', citations: null }] as never });
      const res = await handleAiGenerate(post(toolBody('reel')), env, db(7), w.make);
      expect(res).toMatchObject({ status: 200, body: { content: 'Hook 1: Stop scrubbing your skin', remaining: 7 } });
      const params = (w.create.mock.calls as unknown as [Anthropic.Beta.MessageCreateParamsNonStreaming][])[0]![0];
      expect(params.system).toMatch(/Instagram content/);
      const prompt = params.messages[0]!.content as string;
      expect(prompt).toContain('Rose Clinic');
      expect(prompt).toContain('Hook 1:');
      expect(prompt).toContain('Why your skin feels tight');
    });

    test('the carousel writer returns checked slides and a caption', async () => {
      const json = JSON.stringify({
        slides: [
          { kind: 'cover', label: '(winter skin)', headline: '4 steps to calmer skin', body: '', stat: '' },
          { kind: 'weird', label: '', headline: 'Step one', body: 'Cleanse gently.', stat: '' },
        ],
        caption: 'Save this for winter',
      });
      const w = writer({ content: [{ type: 'text', text: json, citations: null }] as never });
      const res = await handleAiGenerate(post(toolBody('carousel')), env, db(), w.make);
      expect(res.status).toBe(200);
      expect(res.body.slides).toHaveLength(2);
      expect((res.body.slides as { kind: string }[])[1]!.kind).toBe('step');
      expect(res.body.caption).toBe('Save this for winter');
    });

    test('an unusable carousel reply is a plain error', async () => {
      const w = writer({ content: [{ type: 'text', text: 'Sorry, here are some ideas.', citations: null }] as never });
      expect((await handleAiGenerate(post(toolBody('carousel')), env, db(), w.make)).status).toBeGreaterThanOrEqual(500);
    });

    test('parseCarousel needs 2 to 10 slides and trims long fields', () => {
      expect(parseCarousel('no json')).toBeNull();
      expect(parseCarousel(JSON.stringify({ slides: [{ kind: 'cover' }] }))).toBeNull();
      const p = parseCarousel(`Here you go: ${JSON.stringify({ slides: [{ kind: 'cover', headline: 'x'.repeat(200) }, { kind: 'cta', stat: '1234567890123' }] })}`);
      expect(p!.slides[0]!.headline).toHaveLength(140);
      expect(p!.slides[1]!.stat).toHaveLength(12);
      expect(p!.caption).toBe('');
    });
  });
});

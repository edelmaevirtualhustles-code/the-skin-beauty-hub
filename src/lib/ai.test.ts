import { aiAvailable, rewriteAsset } from './ai';

jest.mock('react-native', () => ({ Platform: { OS: 'web' } }));

const res = (body: unknown, init: { ok?: boolean; type?: string } = {}) =>
  ({
    ok: init.ok ?? true,
    headers: { get: () => init.type ?? 'application/json' },
    json: async () => body,
  }) as unknown as Response;

describe('AI writer client', () => {
  test('only offers AI when the function says it is ready', async () => {
    expect(await aiAvailable(jest.fn(async () => res({ ready: true })))).toBe(true);
    expect(await aiAvailable(jest.fn(async () => res({ ready: false })))).toBe(false);
    // The SPA fallback serves HTML when the function is not deployed.
    expect(await aiAvailable(jest.fn(async () => res('<html>', { type: 'text/html' })))).toBe(false);
    expect(await aiAvailable(jest.fn(async () => Promise.reject(new Error('offline'))))).toBe(false);
  });

  test('sends the member token and returns the rewrite', async () => {
    const fetchFn = jest.fn(async () => res({ content: 'New copy', issues: [], remaining: 3 }));
    const input = { business_id: 'b', event_id: 'e', kind: 'announcement' as const, current: 'Old copy' };
    expect(await rewriteAsset('tok', input, fetchFn)).toEqual({ content: 'New copy', issues: [], remaining: 3 });
    expect(fetchFn).toHaveBeenCalledWith('/api/ai-generate', expect.objectContaining({ method: 'POST', headers: expect.objectContaining({ Authorization: 'Bearer tok' }) }));
  });

  test('passes on the server’s plain-language error', async () => {
    const fetchFn = jest.fn(async () => res({ error: 'You have used today’s 40 AI rewrites.' }, { ok: false }));
    await expect(rewriteAsset('tok', { business_id: 'b', event_id: 'e', kind: 'announcement', current: 'x' }, fetchFn)).rejects.toThrow(/40 AI rewrites/);
  });
});

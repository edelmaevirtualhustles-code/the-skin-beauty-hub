import { Platform } from 'react-native';
import type { AssetKind } from './events';

/**
 * The AI writer lives in a Netlify Function at /api/ai-generate. On the web
 * app it is on the same site. The native apps need EXPO_PUBLIC_APP_URL (the
 * site address) to reach it; without it AI rewrites are simply not offered.
 */
function apiUrl(): string | null {
  if (Platform.OS === 'web') return '/api/ai-generate';
  const base = process.env.EXPO_PUBLIC_APP_URL?.trim().replace(/\/+$/, '');
  return base ? `${base}/api/ai-generate` : null;
}

/** True only when the function is deployed and has its keys, so the app never shows a button that can't work. */
export async function aiAvailable(fetchFn: typeof fetch = fetch): Promise<boolean> {
  const url = apiUrl();
  if (!url) return false;
  try {
    const res = await fetchFn(url, { method: 'GET' });
    if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) return false;
    const body = (await res.json()) as { ready?: unknown };
    return body.ready === true;
  } catch {
    return false;
  }
}

export type Rewrite = { content: string; issues: string[]; remaining: number };

export async function rewriteAsset(
  accessToken: string,
  input: { business_id: string; event_id: string; kind: AssetKind; current: string },
  fetchFn: typeof fetch = fetch,
): Promise<Rewrite> {
  const url = apiUrl();
  if (!url) throw new Error('AI writing is not available in this app yet.');
  const res = await fetchFn(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify(input),
  });
  const body = (await res.json().catch(() => ({}))) as Partial<Rewrite> & { error?: string };
  if (!res.ok || typeof body.content !== 'string') throw new Error(body.error ?? 'AI writing is not available right now. Try again soon.');
  return { content: body.content, issues: body.issues ?? [], remaining: body.remaining ?? 0 };
}

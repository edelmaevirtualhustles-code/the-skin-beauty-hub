// Netlify Function: /api/ai-generate (see netlify.toml redirects).
// GET says whether AI writing is set up; POST rewrites one campaign kit asset.
// Needs ANTHROPIC_API_KEY in the Netlify dashboard (never EXPO_PUBLIC_, never
// committed), plus the Supabase URL and anon key the app already uses.
import { handleAiGenerate } from '../lib/aiGenerate';

export default async (req: Request) => {
  let body: unknown = null;
  if (req.method === 'POST') {
    try {
      body = await req.json();
    } catch {
      body = null;
    }
  }
  const result = await handleAiGenerate(
    { method: req.method, authorization: req.headers.get('authorization'), body },
    process.env,
    fetch as never,
  );
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
};

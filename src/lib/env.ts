/**
 * Public configuration, compiled into the bundle at build time.
 * Only EXPO_PUBLIC_ values belong here; they are visible to anyone.
 */
export type PublicConfig = { supabaseUrl: string; supabaseAnonKey: string };

export function readPublicConfig(
  env: Record<string, string | undefined> = {
    EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  },
): { ok: true; config: PublicConfig } | { ok: false; missing: string[] } {
  const url = env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const key = env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const missing: string[] = [];
  if (!url) missing.push('EXPO_PUBLIC_SUPABASE_URL');
  if (!key) missing.push('EXPO_PUBLIC_SUPABASE_ANON_KEY');
  if (!url || !key) return { ok: false, missing };
  return { ok: true, config: { supabaseUrl: url, supabaseAnonKey: key } };
}

import { readPublicConfig } from './env';

test('reports missing public config by name', () => {
  expect(readPublicConfig({})).toEqual({ ok: false, missing: ['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_ANON_KEY'] });
  expect(readPublicConfig({ EXPO_PUBLIC_SUPABASE_URL: 'https://x.supabase.co', EXPO_PUBLIC_SUPABASE_ANON_KEY: ' ' })).toEqual({
    ok: false,
    missing: ['EXPO_PUBLIC_SUPABASE_ANON_KEY'],
  });
  expect(readPublicConfig({ EXPO_PUBLIC_SUPABASE_URL: 'https://x.supabase.co', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'k' })).toEqual({
    ok: true,
    config: { supabaseUrl: 'https://x.supabase.co', supabaseAnonKey: 'k' },
  });
});

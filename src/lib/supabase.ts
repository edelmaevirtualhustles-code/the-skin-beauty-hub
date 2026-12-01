import './polyfills';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import { authStorage } from './authStorage';
import { readPublicConfig } from './env';

const result = readPublicConfig();

export const configError: string[] | null = result.ok ? null : result.missing;

/**
 * The shared Supabase client, or null when the public config is missing.
 * The app shows a setup screen instead of half-working when it is null.
 */
export const supabase: SupabaseClient | null = result.ok
  ? createClient(result.config.supabaseUrl, result.config.supabaseAnonKey, {
      auth: {
        flowType: 'pkce',
        storage: authStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

export function requireSupabase(): SupabaseClient {
  if (!supabase) throw new Error('Supabase is not configured');
  return supabase;
}

export const isWeb = Platform.OS === 'web';

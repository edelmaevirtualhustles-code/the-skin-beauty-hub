import * as Linking from 'expo-linking';

/**
 * The URL an email link should return to. On web this is the current origin
 * (so Netlify deploy previews work); on native it is the app scheme.
 * Every origin used here must be listed in Supabase Auth > URL Configuration.
 */
export function authRedirect(path: '/auth/callback' | '/reset-password'): string {
  return Linking.createURL(path);
}

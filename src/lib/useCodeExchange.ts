import type { SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useRef, useState } from 'react';
import { friendlyAuthError } from './validation';

export type ExchangeState = { status: 'pending' } | { status: 'done' } | { status: 'none' } | { status: 'error'; message: string };

/**
 * Exchanges the one-time ?code= from an email link for a session (PKCE).
 * Runs once per code, even under React strict mode.
 */
export function useCodeExchange(
  client: SupabaseClient,
  code: string | undefined,
  linkError: string | undefined,
): ExchangeState {
  const [state, setState] = useState<ExchangeState>(() =>
    linkError ? { status: 'error', message: linkError } : code ? { status: 'pending' } : { status: 'none' },
  );
  const started = useRef<string | null>(null);

  useEffect(() => {
    if (!code || linkError || started.current === code) return;
    started.current = code;
    client.auth.exchangeCodeForSession(code).then(({ error }) => {
      setState(error ? { status: 'error', message: friendlyAuthError(error) } : { status: 'done' });
    });
  }, [client, code, linkError]);

  return state;
}

/** Supabase puts link problems (e.g. an expired link) in error_description. */
export function linkErrorFrom(params: { error_description?: string | string[]; error?: string | string[] }) {
  const raw = params.error_description ?? params.error;
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return undefined;
  return value.toLowerCase().includes('expired')
    ? 'This link has expired. Request a new one.'
    : 'This link is not valid any more. Request a new one.';
}

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from './auth';
import { type BusinessProfile, fetchProfile } from './onboarding';

/** Loads the active business's profile, with a retry. */
export function useProfile() {
  const { client, activeBusiness } = useAuth();
  const [result, setResult] = useState<{ key: string; profile: BusinessProfile | null; error: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = `${activeBusiness?.id ?? ''}:${attempt}`;
  useEffect(() => {
    if (!activeBusiness) return;
    let live = true;
    fetchProfile(client, activeBusiness.id)
      .then((profile) => live && setResult({ key, profile, error: false }))
      .catch(() => live && setResult({ key, profile: null, error: true }));
    return () => {
      live = false;
    };
  }, [client, activeBusiness, key]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const current = result?.key === key ? result : null;
  return {
    profile: current?.profile ?? null,
    state: !current ? ('loading' as const) : current.error ? ('error' as const) : ('ready' as const),
    retry,
  };
}

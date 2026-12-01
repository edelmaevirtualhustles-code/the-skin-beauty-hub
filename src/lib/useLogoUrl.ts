import type { SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { logoUrl } from './brand';

/** Signed URL for a private logo, or null while loading or when there is none. */
export function useLogoUrl(client: SupabaseClient, path: string | null | undefined): string | null {
  const [loaded, setLoaded] = useState<{ path: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!path) return;
    let live = true;
    logoUrl(client, path).then((url) => live && setLoaded({ path, url }));
    return () => {
      live = false;
    };
  }, [client, path]);
  return path && loaded?.path === path ? loaded.url : null;
}

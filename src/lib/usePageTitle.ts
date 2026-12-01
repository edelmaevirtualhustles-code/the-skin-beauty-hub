import { useEffect } from 'react';
import { Platform } from 'react-native';

const APP = 'The Skin & Beauty Hub';

/** Sets the browser tab title on web, so each page is announced and bookmarked by name. */
export function usePageTitle(title: string | undefined) {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.title = title ? `${title} · ${APP}` : APP;
  }, [title]);
}

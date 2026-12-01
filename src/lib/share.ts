import { Platform, Share } from 'react-native';

/**
 * Copies text on web (clipboard), or opens the share sheet on iOS and Android.
 * Resolves to what happened so the screen can confirm it in words.
 */
export async function copyOrShare(text: string, title: string): Promise<'copied' | 'shared' | 'cancelled'> {
  if (Platform.OS === 'web') {
    const nav = globalThis.navigator as Navigator | undefined;
    if (!nav?.clipboard) throw new Error('Clipboard unavailable');
    await nav.clipboard.writeText(text);
    return 'copied';
  }
  const result = await Share.share({ title, message: text });
  return result.action === Share.dismissedAction ? 'cancelled' : 'shared';
}

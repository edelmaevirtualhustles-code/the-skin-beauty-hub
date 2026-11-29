/**
 * Web session storage.
 *
 * Per the spec, access and refresh tokens are never written to localStorage:
 * they are held in memory only, so closing or reloading the tab signs the
 * user out. The one exception is the short-lived PKCE code verifier, which
 * must survive the round trip through an email link (password reset and
 * email confirmation). Supabase deletes it as soon as the code is exchanged,
 * and it cannot be used to access the account on its own.
 */
const memory = new Map<string, string>();

function isVerifier(key: string) {
  return key.endsWith('-code-verifier');
}

function local(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export const authStorage = {
  getItem(key: string): string | null {
    if (isVerifier(key)) return local()?.getItem(key) ?? null;
    return memory.get(key) ?? null;
  },
  setItem(key: string, value: string): void {
    if (isVerifier(key)) {
      local()?.setItem(key, value);
      return;
    }
    memory.set(key, value);
  },
  removeItem(key: string): void {
    if (isVerifier(key)) local()?.removeItem(key);
    memory.delete(key);
  },
};

/** Test helper. */
export function __clearMemory() {
  memory.clear();
}

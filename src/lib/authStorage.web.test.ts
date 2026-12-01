import { __clearMemory, authStorage } from './authStorage.web';

const store = new Map<string, string>();
const fakeLocalStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  get length() {
    return store.size;
  },
};
Object.defineProperty(window, 'localStorage', { value: fakeLocalStorage, configurable: true });

beforeEach(() => {
  window.localStorage.clear();
  __clearMemory();
});

test('session tokens are kept in memory, never in localStorage', () => {
  authStorage.setItem('sb-abc-auth-token', '{"access_token":"secret"}');
  expect(authStorage.getItem('sb-abc-auth-token')).toContain('secret');
  expect(window.localStorage.length).toBe(0);
  authStorage.removeItem('sb-abc-auth-token');
  expect(authStorage.getItem('sb-abc-auth-token')).toBeNull();
});

test('only the PKCE code verifier survives in localStorage for email links', () => {
  authStorage.setItem('sb-abc-auth-token-code-verifier', 'verifier');
  expect(window.localStorage.getItem('sb-abc-auth-token-code-verifier')).toBe('verifier');
  authStorage.removeItem('sb-abc-auth-token-code-verifier');
  expect(window.localStorage.length).toBe(0);
});

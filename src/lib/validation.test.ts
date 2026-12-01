import { friendlyAuthError, normaliseUrl, parsePrice, validateConfirm, validateEmail, validateNewPassword } from './validation';

describe('validation', () => {
  test('email', () => {
    expect(validateEmail('')).toMatch(/Enter your email/);
    expect(validateEmail('nope')).toMatch(/like name@example.com/);
    expect(validateEmail(' edel@example.com ')).toBeNull();
  });

  test('new password needs 8 characters with a letter and a number', () => {
    expect(validateNewPassword('')).toMatch(/Create a password/);
    expect(validateNewPassword('abc1')).toMatch(/at least 8/);
    expect(validateNewPassword('abcdefgh')).toMatch(/letter and one number/);
    expect(validateNewPassword('glowing1')).toBeNull();
  });

  test('confirm password', () => {
    expect(validateConfirm('glowing1', '')).toMatch(/again/);
    expect(validateConfirm('glowing1', 'glowing2')).toMatch(/do not match/);
    expect(validateConfirm('glowing1', 'glowing1')).toBeNull();
  });

  test('urls get https and must look like a web address', () => {
    expect(normaliseUrl('book.example.com')).toBe('https://book.example.com/');
    expect(normaliseUrl('https://fresha.com/a')).toBe('https://fresha.com/a');
    expect(normaliseUrl('not a url')).toBeNull();
    expect(normaliseUrl('localhost')).toBeNull();
    expect(normaliseUrl('')).toBeNull();
  });

  test('prices', () => {
    expect(parsePrice('120')).toBe(120);
    expect(parsePrice('$89.95')).toBe(89.95);
    expect(parsePrice('1.2.3')).toBeNull();
    expect(parsePrice('free')).toBeNull();
  });

  test('auth errors become plain language', () => {
    expect(friendlyAuthError({ code: 'invalid_credentials' })).toMatch(/do not match/);
    expect(friendlyAuthError({ message: 'Email not confirmed' })).toMatch(/confirm your email/);
    expect(friendlyAuthError({ message: 'Invalid API key', status: 401 })).toMatch(/could not connect to the sign-in service/);
    expect(friendlyAuthError({ message: 'Error sending confirmation email', status: 500 })).toMatch(/could not send the email/);
    expect(friendlyAuthError({ code: 'signup_disabled' })).toMatch(/sign ups are switched off/);
    expect(friendlyAuthError({ code: 'email_address_invalid' })).toMatch(/email address was not accepted/);
    expect(friendlyAuthError({ code: 'user_already_exists' })).toMatch(/already uses this email/);
    expect(friendlyAuthError({ status: 429 })).toMatch(/Too many attempts/);
    expect(friendlyAuthError({ message: 'Failed to fetch' })).toMatch(/connection/);
    expect(friendlyAuthError({ code: 'something_new' })).toMatch(/try again/);
  });
});

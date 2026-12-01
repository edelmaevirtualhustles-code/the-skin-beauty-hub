/** Plain-language validation. Each function returns an error message or null. */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const PASSWORD_MIN = 8;

export function validateEmail(value: string): string | null {
  const v = value.trim();
  if (!v) return 'Enter your email address.';
  if (!EMAIL.test(v)) return 'Enter an email address like name@example.com.';
  return null;
}

export function validateNewPassword(value: string): string | null {
  if (!value) return 'Create a password.';
  if (value.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) return 'Use at least one letter and one number.';
  return null;
}

export function validatePasswordPresent(value: string): string | null {
  return value ? null : 'Enter your password.';
}

export function validateConfirm(password: string, confirm: string): string | null {
  if (!confirm) return 'Type your password again.';
  return password === confirm ? null : 'The passwords do not match.';
}

/** Accepts "https://..." links; adds https:// if the person left it off. */
export function normaliseUrl(value: string): string | null {
  const v = value.trim();
  if (!v) return null;
  const withScheme = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const url = new URL(withScheme);
    if (!url.hostname.includes('.')) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Parses "120", "120.50" or "$120" into a non-negative number. */
export function parsePrice(value: string): number | null {
  const cleaned = value.replace(/[^0-9.]/g, '');
  if (!cleaned || cleaned.split('.').length > 2) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < 0 || n > 100000) return null;
  return Math.round(n * 100) / 100;
}

/** Supabase auth errors, translated into what happened and what to do. */
export function friendlyAuthError(error: { message?: string; code?: string; status?: number } | null): string {
  if (!error) return 'Something went wrong. Please try again.';
  const code = error.code ?? '';
  const msg = (error.message ?? '').toLowerCase();
  if (code === 'invalid_credentials' || msg.includes('invalid login credentials'))
    return 'That email and password do not match. Check them, or reset your password.';
  if (code === 'email_not_confirmed' || msg.includes('email not confirmed'))
    return 'Please confirm your email first. We sent you a link when you signed up.';
  if (code === 'user_already_exists' || msg.includes('already registered'))
    return 'An account already uses this email. Sign in instead, or reset your password.';
  if (code === 'weak_password' || msg.includes('password should'))
    return 'Choose a stronger password: at least 8 characters with a letter and a number.';
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || error.status === 429)
    return 'Too many attempts. Please wait a minute and try again.';
  if (code === 'same_password') return 'Choose a password you have not used for this account before.';
  if (msg.includes('network') || msg.includes('failed to fetch'))
    return 'We could not reach the server. Check your connection and try again.';
  if (msg.includes('invalid api key') || code === 'no_authorization' || error.status === 401)
    return 'The app could not connect to the sign-in service. Please contact support so we can fix the app settings.';
  if (msg.includes('sending confirmation email') || msg.includes('sending magic link') || msg.includes('sending recovery email'))
    return 'We could not send the email just now. Please wait a few minutes and try again.';
  if (code === 'signup_disabled' || msg.includes('signups not allowed'))
    return 'New sign ups are switched off right now. Please contact support.';
  if (code === 'email_address_invalid' || (msg.includes('email address') && msg.includes('invalid')))
    return 'That email address was not accepted. Check it, or try another email.';
  if (code === 'flow_state_not_found' || code === 'flow_state_expired' || msg.includes('code verifier'))
    return 'This link has expired or was opened in a different browser. Request a new one from the same browser.';
  return 'Something went wrong. Please try again.';
}

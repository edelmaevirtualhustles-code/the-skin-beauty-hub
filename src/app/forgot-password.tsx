import { Link } from 'expo-router';
import { useState } from 'react';
import { AuthLayout } from '@/components/AuthLayout';
import { Button, Notice, TextField } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { authRedirect } from '@/lib/redirects';
import { friendlyAuthError, validateEmail } from '@/lib/validation';

export default function ForgotPassword() {
  const { client } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit() {
    const e = validateEmail(email);
    setError(e);
    setFormError(null);
    if (e) return;
    setSubmitting(true);
    const { error: apiError } = await client.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: authRedirect('/reset-password'),
    });
    setSubmitting(false);
    if (apiError) {
      setFormError(friendlyAuthError(apiError));
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <AuthLayout
        title="Check your email"
        intro={`If an account uses ${email.trim()}, we've sent a link to choose a new password. Open it in this browser or on this device.`}
      >
        <Link href="/sign-in" asChild>
          <Button label="Back to sign in" variant="secondary" fullWidth />
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Reset your password" intro="Enter your email and we'll send you a link to choose a new password.">
      {formError ? <Notice tone="error" message={formError} /> : null}
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        error={error}
        autoComplete="email"
        textContentType="emailAddress"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="send"
        onSubmitEditing={submit}
      />
      <Button label="Send reset link" onPress={submit} loading={submitting} fullWidth />
      <Link href="/sign-in" asChild>
        <Button label="Back to sign in" variant="tertiary" />
      </Link>
    </AuthLayout>
  );
}

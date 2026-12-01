import { Link, router } from 'expo-router';
import { useRef, useState } from 'react';
import { type TextInputInstance, View } from 'react-native';
import { AuthLayout } from '@/components/AuthLayout';
import { PricingPromise } from '@/components/PricingPromise';
import { AppText, Button, Notice, TextField } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { authRedirect } from '@/lib/redirects';
import { friendlyAuthError, validateConfirm, validateEmail, validateNewPassword } from '@/lib/validation';
import { space } from '@/theme/theme';

export default function SignUp() {
  const { client } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const passwordRef = useRef<TextInputInstance>(null);
  const confirmRef = useRef<TextInputInstance>(null);

  async function submit() {
    const next = {
      email: validateEmail(email),
      password: validateNewPassword(password),
      confirm: validateConfirm(password, confirm),
    };
    setErrors(next);
    setFormError(null);
    if (next.email || next.password || next.confirm) return;
    setSubmitting(true);
    const { data, error } = await client.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: authRedirect('/auth/callback') },
    });
    setSubmitting(false);
    if (error) {
      setFormError(friendlyAuthError(error));
      return;
    }
    if (data.session) {
      // Email confirmation is switched off in Supabase, so the account is ready.
      router.replace('/');
      return;
    }
    setSentTo(email.trim());
  }

  async function resend() {
    if (!sentTo) return;
    setResendState('sending');
    const { error } = await client.auth.resend({
      type: 'signup',
      email: sentTo,
      options: { emailRedirectTo: authRedirect('/auth/callback') },
    });
    setResendState(error ? 'error' : 'sent');
  }

  if (sentTo) {
    return (
      <AuthLayout title="Check your email" intro={`We sent a confirmation link to ${sentTo}. Open it on this device to finish creating your account.`}>
        {resendState === 'sent' ? <Notice tone="success" title="Sent again" message="A new confirmation email is on its way." /> : null}
        {resendState === 'error' ? (
          <Notice tone="error" message="We could not resend the email. Please wait a minute and try again." />
        ) : null}
        <AppText variant="supporting" tone="muted">
          Can’t find it? Check your spam or promotions folder.
        </AppText>
        <Button label="Resend email" variant="secondary" onPress={resend} loading={resendState === 'sending'} fullWidth />
        <Link href="/sign-in" asChild>
          <Button label="Back to sign in" variant="tertiary" />
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Create your account" intro="365 days of marketing. One simple hub.">
      {formError ? <Notice tone="error" title="We couldn't create your account" message={formError} /> : null}
      <View style={{ gap: space.lg }}>
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          error={errors.email}
          autoComplete="email"
          textContentType="emailAddress"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <TextField
          ref={passwordRef}
          label="Password"
          hint="At least 8 characters, with a letter and a number."
          value={password}
          onChangeText={setPassword}
          error={errors.password}
          secureTextEntry
          revealable
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="next"
          onSubmitEditing={() => confirmRef.current?.focus()}
        />
        <TextField
          ref={confirmRef}
          label="Confirm password"
          value={confirm}
          onChangeText={setConfirm}
          error={errors.confirm}
          secureTextEntry
          revealable
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
      </View>
      <Button label="Create account" onPress={submit} loading={submitting} fullWidth />
      <PricingPromise />
      <View style={{ gap: space.sm }}>
        <AppText variant="supporting" tone="muted">
          Already have an account?
        </AppText>
        <Link href="/sign-in" asChild>
          <Button label="Sign in" variant="secondary" fullWidth />
        </Link>
      </View>
    </AuthLayout>
  );
}

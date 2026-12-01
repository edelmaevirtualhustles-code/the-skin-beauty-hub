import { Link, router } from 'expo-router';
import { useRef, useState } from 'react';
import { type TextInputInstance, View } from 'react-native';
import { AuthLayout } from '@/components/AuthLayout';
import { AppText, Button, Notice, TextField } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { friendlyAuthError, validateEmail, validatePasswordPresent } from '@/lib/validation';
import { space } from '@/theme/theme';

export default function SignIn() {
  const { client } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string | null; password?: string | null }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const passwordRef = useRef<TextInputInstance>(null);

  async function submit() {
    const next = { email: validateEmail(email), password: validatePasswordPresent(password) };
    setErrors(next);
    setFormError(null);
    if (next.email || next.password) return;
    setSubmitting(true);
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    setSubmitting(false);
    if (error) {
      setFormError(friendlyAuthError(error));
      return;
    }
    router.replace('/');
  }

  return (
    <AuthLayout title="Welcome back" intro="Sign in to your marketing hub.">
      {formError ? <Notice tone="error" title="We couldn't sign you in" message={formError} /> : null}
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
          value={password}
          onChangeText={setPassword}
          error={errors.password}
          secureTextEntry
          revealable
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
      </View>
      <Button label="Sign in" onPress={submit} loading={submitting} fullWidth />
      <Link href="/forgot-password" asChild>
        <Button label="Forgot your password?" variant="tertiary" />
      </Link>
      <View style={{ gap: space.sm }}>
        <AppText variant="supporting" tone="muted">
          New to The Skin &amp; Beauty Hub?
        </AppText>
        <Link href="/sign-up" asChild>
          <Button label="Create an account" variant="secondary" fullWidth />
        </Link>
      </View>
    </AuthLayout>
  );
}

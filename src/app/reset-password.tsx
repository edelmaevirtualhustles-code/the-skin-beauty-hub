import { Link, router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { type TextInputInstance, View } from 'react-native';
import { AuthLayout } from '@/components/AuthLayout';
import { Loading } from '@/components/Loading';
import { Button, Notice, TextField } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { linkErrorFrom, useCodeExchange } from '@/lib/useCodeExchange';
import { friendlyAuthError, validateConfirm, validateNewPassword } from '@/lib/validation';
import { space } from '@/theme/theme';

export default function ResetPassword() {
  const { client, session, clearRecovery } = useAuth();
  const params = useLocalSearchParams<{ code?: string; error_description?: string; error?: string }>();
  const exchange = useCodeExchange(client, params.code, linkErrorFrom(params));
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const confirmRef = useRef<TextInputInstance>(null);

  if (exchange.status === 'pending') return <Loading label="Checking your link" />;

  if (exchange.status === 'error' || (exchange.status === 'none' && !session)) {
    return (
      <AuthLayout title="This link can't be used" intro={exchange.status === 'error' ? exchange.message : 'Open the link from your reset email, or request a new one.'}>
        <Link href="/forgot-password" asChild>
          <Button label="Request a new link" fullWidth />
        </Link>
        <Link href="/sign-in" asChild>
          <Button label="Back to sign in" variant="tertiary" />
        </Link>
      </AuthLayout>
    );
  }

  if (done) {
    return (
      <AuthLayout title="Password updated" intro="Your new password is saved and you're signed in.">
        <Button
          label="Continue"
          fullWidth
          onPress={() => {
            clearRecovery();
            router.replace('/');
          }}
        />
      </AuthLayout>
    );
  }

  async function submit() {
    const next = { password: validateNewPassword(password), confirm: validateConfirm(password, confirm) };
    setErrors(next);
    setFormError(null);
    if (next.password || next.confirm) return;
    setSubmitting(true);
    const { error } = await client.auth.updateUser({ password });
    setSubmitting(false);
    if (error) {
      setFormError(friendlyAuthError(error));
      return;
    }
    setDone(true);
  }

  return (
    <AuthLayout title="Choose a new password">
      {formError ? <Notice tone="error" message={formError} /> : null}
      <View style={{ gap: space.lg }}>
        <TextField
          label="New password"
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
          label="Confirm new password"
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
      <Button label="Save new password" onPress={submit} loading={submitting} fullWidth />
    </AuthLayout>
  );
}

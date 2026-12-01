import { Link, Redirect, useLocalSearchParams } from 'expo-router';
import { AuthLayout } from '@/components/AuthLayout';
import { Loading } from '@/components/Loading';
import { Button } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { linkErrorFrom, useCodeExchange } from '@/lib/useCodeExchange';

/** Landing page for the email confirmation link. */
export default function AuthCallback() {
  const { client, session } = useAuth();
  const params = useLocalSearchParams<{ code?: string; error_description?: string; error?: string }>();
  const exchange = useCodeExchange(client, params.code, linkErrorFrom(params));

  if (exchange.status === 'pending') return <Loading label="Confirming your email" />;
  if (exchange.status === 'done' || (exchange.status === 'none' && session)) return <Redirect href="/" />;

  return (
    <AuthLayout
      title="We couldn't confirm your email"
      intro={
        exchange.status === 'error'
          ? `${exchange.message} If you already confirmed your email, you can sign in now.`
          : 'Open the confirmation link from your email on the device where you signed up.'
      }
    >
      <Link href="/sign-in" asChild>
        <Button label="Go to sign in" fullWidth />
      </Link>
    </AuthLayout>
  );
}

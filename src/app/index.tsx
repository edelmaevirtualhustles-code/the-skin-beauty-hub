import { Redirect } from 'expo-router';
import { useAuth } from '@/lib/auth';

/** Sends people to the right place for where they are in setup. */
export default function Index() {
  const { session, activeBusiness, recovering } = useAuth();
  if (recovering) return <Redirect href="/reset-password" />;
  if (!session) return <Redirect href="/sign-in" />;
  if (!activeBusiness) return <Redirect href="/onboarding" />;
  return <Redirect href="/home" />;
}

// Per-weight imports so only the three weights we use are shipped.
import { Montserrat_400Regular } from '@expo-google-fonts/montserrat/400Regular';
import { Montserrat_500Medium } from '@expo-google-fonts/montserrat/500Medium';
import { Montserrat_600SemiBold } from '@expo-google-fonts/montserrat/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LoadError } from '@/components/LoadError';
import { Loading } from '@/components/Loading';
import { SetupNeeded } from '@/components/SetupNeeded';
import { AuthProvider, useAuth } from '@/lib/auth';
import { configError, supabase } from '@/lib/supabase';
import { colors } from '@/theme/theme';
import { installWebGlobalStyles } from '@/theme/webGlobalStyles';

installWebGlobalStyles();

function RootStack() {
  const { session, loading, activeBusiness, businessesError, refreshBusinesses, signOut } = useAuth();
  if (loading) return <Loading />;
  if (session && businessesError && !activeBusiness) {
    return <LoadError message={businessesError} onRetry={refreshBusinesses} onSignOut={signOut} />;
  }
  const signedIn = Boolean(session);
  const onboarded = Boolean(activeBusiness);
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.surface.base },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'The Skin & Beauty Hub' }} />
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ title: 'Sign in · The Skin & Beauty Hub' }} />
        <Stack.Screen name="sign-up" options={{ title: 'Create your account · The Skin & Beauty Hub' }} />
        <Stack.Screen name="forgot-password" options={{ title: 'Reset your password · The Skin & Beauty Hub' }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !onboarded}>
        <Stack.Screen name="onboarding" options={{ title: 'Set up your business · The Skin & Beauty Hub' }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && onboarded}>
        <Stack.Screen name="home" options={{ title: 'Home · The Skin & Beauty Hub' }} />
      </Stack.Protected>
      <Stack.Screen name="reset-password" options={{ title: 'Choose a new password · The Skin & Beauty Hub' }} />
      <Stack.Screen name="auth/callback" options={{ title: 'Signing you in · The Skin & Beauty Hub' }} />
      <Stack.Screen name="design-system" options={{ title: 'Design system · The Skin & Beauty Hub' }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Montserrat_400Regular, Montserrat_500Medium, Montserrat_600SemiBold });
  // If fonts fail to load the app still works with the system font.
  const ready = fontsLoaded || Boolean(fontError);
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {!ready ? (
        <Loading />
      ) : configError || !supabase ? (
        <SetupNeeded missing={configError ?? []} />
      ) : (
        <AuthProvider client={supabase}>
          <RootStack />
        </AuthProvider>
      )}
    </SafeAreaProvider>
  );
}

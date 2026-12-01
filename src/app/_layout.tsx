// Per-weight imports so only the weights we use are shipped.
import { LibreBaskerville_700Bold } from '@expo-google-fonts/libre-baskerville/700Bold';
import { Poppins_400Regular } from '@expo-google-fonts/poppins/400Regular';
import { Poppins_500Medium } from '@expo-google-fonts/poppins/500Medium';
import { Poppins_600SemiBold } from '@expo-google-fonts/poppins/600SemiBold';
import { Poppins_700Bold } from '@expo-google-fonts/poppins/700Bold';
import { useFonts } from 'expo-font';
import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LoadError } from '@/components/LoadError';
import { Loading } from '@/components/Loading';
import { SetupNeeded } from '@/components/SetupNeeded';
import { ShellContext } from '@/components/shell/ShellContext';
import { Sidebar } from '@/components/shell/Sidebar';
import { TabBar } from '@/components/shell/TabBar';
import { AuthProvider, useAuth } from '@/lib/auth';
import { showsShell } from '@/lib/nav';
import { configError, supabase } from '@/lib/supabase';
import { FontStyleProvider } from '@/theme/FontStyle';
import { colors, layout } from '@/theme/theme';
import { installWebGlobalStyles } from '@/theme/webGlobalStyles';

installWebGlobalStyles();

function RootStack() {
  const { session, loading, activeBusiness, businessesError, refreshBusinesses, signOut } = useAuth();
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  if (loading) return <Loading />;
  if (session && businessesError && !activeBusiness) {
    return <LoadError message={businessesError} onRetry={refreshBusinesses} onSignOut={signOut} />;
  }
  const signedIn = Boolean(session);
  const onboarded = Boolean(activeBusiness);
  // App shell from the prototype: burgundy sidebar on desktop, bottom tabs on phones.
  const shell = signedIn && onboarded && showsShell(pathname);
  const desktop = width >= layout.desktopBreakpoint;
  const tabBar = shell && !desktop;
  return (
    <FontStyleProvider value={activeBusiness?.font_style ?? 'elegant'}>
    <ShellContext.Provider value={{ tabBar }}>
    <View style={{ flex: 1, flexDirection: 'row' }}>
    {shell && desktop ? <Sidebar /> : null}
    <View style={{ flex: 1, minWidth: 0 }}>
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
        <Stack.Screen name="create" options={{ title: 'Create · The Skin & Beauty Hub' }} />
        <Stack.Screen name="more" options={{ title: 'More · The Skin & Beauty Hub' }} />
        <Stack.Screen name="designs" options={{ title: 'Branded designs · The Skin & Beauty Hub' }} />
        <Stack.Screen name="plan" options={{ title: 'Your plan · The Skin & Beauty Hub' }} />
        <Stack.Screen name="settings" options={{ title: 'Brand settings · The Skin & Beauty Hub' }} />
        <Stack.Screen name="invoices/index" options={{ title: 'Invoices and purchases · The Skin & Beauty Hub' }} />
        <Stack.Screen name="invoices/new" options={{ title: 'New invoice · The Skin & Beauty Hub' }} />
        <Stack.Screen name="invoices/[id]/index" options={{ title: 'Invoice · The Skin & Beauty Hub' }} />
        <Stack.Screen name="invoices/[id]/edit" options={{ title: 'Edit invoice · The Skin & Beauty Hub' }} />
        <Stack.Screen name="purchases/new" options={{ title: 'Record a purchase · The Skin & Beauty Hub' }} />
        <Stack.Screen name="events/index" options={{ title: 'Events & Community · The Skin & Beauty Hub' }} />
        <Stack.Screen name="events/[id]" options={{ title: 'Event campaign · The Skin & Beauty Hub' }} />
        <Stack.Screen name="carousels/index" options={{ title: 'Carousels · The Skin & Beauty Hub' }} />
        <Stack.Screen name="carousels/[id]" options={{ title: 'Carousel editor · The Skin & Beauty Hub' }} />
        <Stack.Screen name="instagram" options={{ title: 'Instagram tools · The Skin & Beauty Hub' }} />
      </Stack.Protected>
      <Stack.Screen name="reset-password" options={{ title: 'Choose a new password · The Skin & Beauty Hub' }} />
      <Stack.Screen name="auth/callback" options={{ title: 'Signing you in · The Skin & Beauty Hub' }} />
      <Stack.Screen name="design-system" options={{ title: 'Design system · The Skin & Beauty Hub' }} />
    </Stack>
    {tabBar ? <TabBar /> : null}
    </View>
    </View>
    </ShellContext.Provider>
    </FontStyleProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    LibreBaskerville_700Bold,
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
  });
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

import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { SafeAreaProvider } from 'react-native-safe-area-context';
// One file per weight: importing from the package itself puts every weight and italic in the app.
import { useFonts } from 'expo-font';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display/700Bold';
import { Manrope_400Regular } from '@expo-google-fonts/manrope/400Regular';
import { Manrope_500Medium } from '@expo-google-fonts/manrope/500Medium';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { Platform } from 'react-native';
import { ThemeProvider, useTheme, fonts } from '@/lib/theme';
import { AuthProvider, useAuth } from '@/lib/auth';
import { flush } from '@/lib/outbox';
import { useActivity } from '@/lib/activity';
import { useWebUpdates } from '@/lib/web-update';
import { useAppUpdates } from '@/lib/app-update';
import { Loading } from '@/components/ui';
import { LangProvider, useI18n } from '@/lib/i18n';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Signed out: only the sign-in screen. Signed in: the tabs, and the screens opened from them. */
function Gate() {
  const { ready, me } = useAuth();
  const { c, dark } = useTheme();
  const { t, lang, setLang } = useI18n();
  // The language saved on the server wins (it follows the person to any phone).
  const saved = me?.user.language;
  useEffect(() => { if (saved && saved !== lang) setLang(saved); }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps
  const segments = useSegments();
  const router = useRouter();
  useActivity(segments, ready);
  useWebUpdates();
  useAppUpdates(segments[0]);
  useEffect(() => { void SystemUI.setBackgroundColorAsync(c.bg); }, [c.bg]);
  useEffect(() => {
    if (!ready) return;
    const onLogin = segments[0] === 'login' || segments[0] === 'join';
    // The page after Stripe Checkout: open signed in or out, before the first-run questions.
    const welcome = segments[0] === 'welcome';
    // The steps for the app icon: also open signed out, because Instagram's "open in browser" lands there without a sign-in.
    const steps = segments[0] === 'home-icon';
    if (!me && !onLogin && !welcome && !steps) router.replace('/login');
    else if (me && onLogin) router.replace(me.needsIntake ? '/intake' : '/');
    else if (welcome) { /* stay */ }
    else if (me?.needsIntake && segments[0] !== 'intake') router.replace('/intake');
    else if (me?.membership.locked && !['membership', 'profile', 'intake'].includes(segments[0] ?? '')) router.replace('/membership');
    if (me) void flush();
  }, [ready, me, segments, router]);
  if (!ready) return <Loading />;
  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      {/* On an iPhone the clock and battery follow the page's statusBarStyle, not StatusBar: without it they follow the phone's
          own dark mode and turn white on our light pages. */}
      <Stack screenOptions={{ statusBarStyle: dark ? 'light' : 'dark', headerBackButtonDisplayMode: 'minimal', headerStyle: { backgroundColor: c.bg }, headerTintColor: c.ink, headerTitleStyle: { fontFamily: fonts.bold }, headerShadowVisible: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Noskov Fitness' }} />
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="join" options={{ headerShown: false }} />
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
        <Stack.Screen name="home-icon" options={{ headerShown: false }} />
        <Stack.Screen name="invite" options={{ title: t('Invite a friend') }} />
        <Stack.Screen name="profile" options={{ title: t('Profile and settings') }} />
        <Stack.Screen name="intake" options={{ title: t('About you') }} />
        <Stack.Screen name="nearby" options={{ title: t('Pods near you') }} />
        <Stack.Screen name="pause" options={{ title: t('Pause membership') }} />
        <Stack.Screen name="delete-account" options={{ title: t('Delete account') }} />
        <Stack.Screen name="journal-settings" options={{ title: t('Food') }} />
        <Stack.Screen name="balance" options={{ title: t('Your balance') }} />
        <Stack.Screen name="membership" options={{ title: t('Membership') }} />
        <Stack.Screen name="history" options={{ title: t('History') }} />
        <Stack.Screen name="workout/[id]" options={{ title: t('Workout') }} />
        <Stack.Screen name="session" options={{ title: '' }} />
        <Stack.Screen name="demo" options={{ title: '', presentation: 'modal', headerStyle: { backgroundColor: '#000' }, headerTintColor: '#fff' }} />
        <Stack.Screen name="log" options={{ title: t('Log your result'), presentation: 'modal' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({ DMSans_400Regular, DMSans_500Medium, DMSans_700Bold, PlayfairDisplay_700Bold, Manrope_400Regular, Manrope_500Medium, Manrope_700Bold });
  useEffect(() => { if (loaded) void SplashScreen.hideAsync().catch(() => undefined); }, [loaded]);
  // The web version draws at once and swaps the fonts in when they arrive; a phone waits behind the splash screen.
  if (!loaded && Platform.OS !== 'web') return null;
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <LangProvider>
          <AuthProvider>
            <Gate />
          </AuthProvider>
        </LangProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

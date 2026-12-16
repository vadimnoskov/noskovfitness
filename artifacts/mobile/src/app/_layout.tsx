import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, DMSans_400Regular, DMSans_500Medium, DMSans_700Bold } from '@expo-google-fonts/dm-sans';
import { PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display';
import { ThemeProvider, useTheme, fonts } from '@/lib/theme';
import { AuthProvider, useAuth } from '@/lib/auth';
import { flush } from '@/lib/outbox';
import { Loading } from '@/components/ui';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Signed out: only the sign-in screen. Signed in: the tabs, and the screens opened from them. */
function Gate() {
  const { ready, me } = useAuth();
  const { c, dark } = useTheme();
  const segments = useSegments();
  const router = useRouter();
  useEffect(() => { void SystemUI.setBackgroundColorAsync(c.bg); }, [c.bg]);
  useEffect(() => {
    if (!ready) return;
    const onLogin = segments[0] === 'login' || segments[0] === 'join';
    if (!me && !onLogin) router.replace('/login');
    else if (me && onLogin) router.replace(me.needsIntake ? '/intake' : '/');
    else if (me?.needsIntake && segments[0] !== 'intake') router.replace('/intake');
    else if (me?.membership.locked && !['membership', 'profile', 'intake'].includes(segments[0] ?? '')) router.replace('/membership');
    if (me) void flush();
  }, [ready, me, segments, router]);
  if (!ready) return <Loading />;
  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerStyle: { backgroundColor: c.bg }, headerTintColor: c.ink, headerTitleStyle: { fontFamily: fonts.bold }, headerShadowVisible: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="join" options={{ headerShown: false }} />
        <Stack.Screen name="invite" options={{ title: 'Invite a friend' }} />
        <Stack.Screen name="profile" options={{ title: 'Profile and settings' }} />
        <Stack.Screen name="intake" options={{ title: 'About you' }} />
        <Stack.Screen name="nearby" options={{ title: 'Pods near you' }} />
        <Stack.Screen name="pause" options={{ title: 'Pause membership' }} />
        <Stack.Screen name="delete-account" options={{ title: 'Delete account' }} />
        <Stack.Screen name="membership" options={{ title: 'Membership' }} />
        <Stack.Screen name="history" options={{ title: 'History' }} />
        <Stack.Screen name="workout/[id]" options={{ title: 'Workout' }} />
        <Stack.Screen name="session" options={{ title: '' }} />
        <Stack.Screen name="demo" options={{ title: '', presentation: 'modal', headerStyle: { backgroundColor: '#000' }, headerTintColor: '#fff' }} />
        <Stack.Screen name="log" options={{ title: 'Log your result', presentation: 'modal' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({ DMSans_400Regular, DMSans_500Medium, DMSans_700Bold, PlayfairDisplay_700Bold });
  useEffect(() => { if (loaded) void SplashScreen.hideAsync().catch(() => undefined); }, [loaded]);
  if (!loaded) return null;
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <Gate />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

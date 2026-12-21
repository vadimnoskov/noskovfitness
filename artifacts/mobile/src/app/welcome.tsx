import { Linking, Platform, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { fonts, useTheme } from '@/lib/theme';
import { Button, Card, H1, H2, P, Screen, Small } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';

const IOS_URL = process.env.EXPO_PUBLIC_IOS_APP_URL;
const ANDROID_URL = process.env.EXPO_PUBLIC_ANDROID_APP_URL;

/**
 * After Stripe Checkout (/app/welcome?i=CODE, decision 0039), or right after signing up through the group link
 * (?nocard=1, decision 0048): you're in, then how to get the app. Until the store apps
 * are approved, "add to Home Screen" from the browser works on both phones; set EXPO_PUBLIC_IOS_APP_URL and
 * EXPO_PUBLIC_ANDROID_APP_URL to show the store links instead.
 */
export default function Welcome() {
  const { c } = useTheme();
  const { t } = useI18n();
  const { me } = useAuth();
  const { nocard } = useLocalSearchParams<{ nocard?: string }>();
  const router = useRouter();
  const step = (n: number, text: string) => (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: c.accentSoftInk, width: 18 }}>{n}</Text>
      <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: c.ink }}>{text}</Text>
    </View>
  );
  return (
    <Screen>
      <View style={{ height: 32 }} />
      <H1>{t("You're in!")}</H1>
      <P>{nocard ? t("You'll see the challenge on Today, and your group in Pod.") : t("Nothing was charged today. You'll see the challenge on Today, and your group in Pod.")}</P>
      <Card>
        <H2>{t('iPhone')}</H2>
        {IOS_URL ? <Button title={t('Get it on the App Store')} onPress={() => void Linking.openURL(IOS_URL)} /> : (
          <View style={{ gap: 6 }}>
            {step(1, t('Open this page in Safari.'))}
            {step(2, t('Tap Share (the square with an arrow), then "Add to Home Screen".'))}
            {step(3, t('Open Noskov Fitness from your Home Screen and sign in with the same email.'))}
          </View>
        )}
      </Card>
      <Card>
        <H2>{t('Android')}</H2>
        {ANDROID_URL ? <Button title={t('Get it on Google Play')} onPress={() => void Linking.openURL(ANDROID_URL)} /> : (
          <View style={{ gap: 6 }}>
            {step(1, t('Open this page in Chrome.'))}
            {step(2, t('Tap the ⋮ menu, then "Add to Home screen".'))}
            {step(3, t('Open Noskov Fitness from your Home screen and sign in with the same email.'))}
          </View>
        )}
      </Card>
      <Button kind="teal" title={me ? t('Open in the browser') : t('Sign in')} onPress={() => router.replace(me ? '/' : '/login')} />
      {Platform.OS !== 'web' ? null : <Small>{t('You can also keep using it right here in the browser.')}</Small>}
    </Screen>
  );
}

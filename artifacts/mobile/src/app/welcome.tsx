import { useEffect } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, H1, Loading, P, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';

/**
 * Where Stripe Checkout comes back to (/app/welcome?i=CODE, decision 0039). Signed in: straight on into the app
 * (first-run questions, then Today); the app icon is offered after the first workout instead (decision 0049).
 * Signed out (Checkout finished in another browser): "You're in" and Sign in.
 */
export default function Welcome() {
  const { t } = useI18n();
  const { me } = useAuth();
  const router = useRouter();
  useEffect(() => { if (me) router.replace(me.needsIntake ? '/intake' : '/'); }, [me, router]);
  if (me) return <Loading />;
  return (
    <Screen>
      <View style={{ height: 32 }} />
      <H1>{t("You're in!")}</H1>
      <P>{t("Nothing was charged today. You'll see the challenge on Today, and your group in Pod.")}</P>
      <Button title={t('Sign in')} onPress={() => router.replace('/login')} />
    </Screen>
  );
}

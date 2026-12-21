import { useCallback, useState } from 'react';
import { Linking, Platform } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { AppMembership } from '@workspace/api-zod';
import { useLive } from '@/lib/live';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button, Card, ErrorNote, H2, Loading, P, Screen, Small } from '@/components/ui';
import { useI18n } from '@/lib/i18n';

const day = (d: string, locale: string) => new Date(`${d}T12:00:00`).toLocaleDateString(locale, { month: 'long', day: 'numeric' });

/**
 * Membership (decision 0034): free days, the subscription, or a comp. Subscribing and cancelling happen on Stripe's
 * web pages (Checkout and the customer portal), then come back here.
 */
export default function Membership() {
  const { me, refresh, signOut } = useAuth();
  const router = useRouter();
  const { t, locale } = useI18n();
  const { done } = useLocalSearchParams<{ done?: string }>();
  const [m, setM] = useState<AppMembership | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setM(await api.membership()); await refresh(); } catch (e) { setError((e as Error).message); }
  }, [refresh]);
  useLive(load);
  const open = async (get: () => Promise<{ url: string }>) => {
    setBusy(true); setError(null);
    try {
      const { url } = await get();
      if (Platform.OS === 'web') window.location.href = url; else await Linking.openURL(url);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  if (!m) return error ? <Screen><ErrorNote message={error} /></Screen> : <Loading />;
  return (
    <Screen>
      {done && m.state === 'subscribed' ? <Card tone="teal"><H2>{t('Welcome aboard')}</H2><P>{t("You're subscribed. Thank you for supporting Olga's work.")}</P></Card> : null}
      {done && m.state !== 'subscribed' ? <Card tone="accent"><P>{t('Payment is being confirmed. Pull down to refresh in a moment.')}</P></Card> : null}
      <Card tone={m.locked ? 'accent' : undefined}>
        <H2>{m.label}</H2>
        <P>{m.detail}</P>
        {m.state === 'free' || m.state === 'ended' ? <Small>{m.price}</Small> : null}
        {m.offerUntil && m.canSubscribe ? <Small>{t('First charge on {date}, not before.', { date: day(m.offerUntil, locale) })}</Small> : null}
        {m.canSubscribe ? <Button title={m.offerUntil ? t('Add a card to keep going') : t('Subscribe, {price}', { price: m.price.replace(/^(Founding member|Участник-основатель), /, '') })} busy={busy} onPress={() => void open(api.checkout)} /> : null}
        {m.canManage ? <Button kind="quiet" title={m.state === 'past_due' ? t('Update my card') : t('Manage or cancel')} busy={busy} onPress={() => void open(api.billingPortal)} /> : null}
        {m.state === 'ended' && !m.canSubscribe ? <Small>{t('Subscriptions open soon. Ask Olga or Vadim in the meantime.')}</Small> : null}
      </Card>
      {m.state === 'free' || m.state === 'ended' ? (
        <Card>
          <H2>{t('What you get')}</H2>
          <P>• {t('A new workout every training day, written by Olga, for light dumbbells at home')}</P>
          <P>• {t('Short demo videos and plain-words coaching')}</P>
          <P>• {t("Your small pod to cheer you on, and Olga's note each week")}</P>
          <P>• {t('Ask Coach: questions answered by Olga or Vadim')}</P>
          <Small>{t('Cancel any time in two taps. You can also pause for up to 3 months a year.')}</Small>
        </Card>
      ) : null}
      {error ? <ErrorNote message={error} /> : null}
      {m.locked ? <Button kind="quiet" title={t('Sign out')} onPress={() => void signOut()} /> : me && !m.locked ? <Button kind="quiet" title={t('Back')} onPress={() => router.back()} /> : null}
    </Screen>
  );
}

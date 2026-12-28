import { useState } from 'react';
import { useRouter } from 'expo-router';
import { api } from '@/lib/api';
import { forgetVisitor } from '@/lib/activity';
import { useAuth } from '@/lib/auth';
import { Button, Card, ErrorNote, Field, H2, P, Screen, Small } from '@/components/ui';
import { useI18n } from '@/lib/i18n';

/**
 * Delete my account (decision 0036; Apple requires it in apps with sign-up). Typing DELETE guards against a slip.
 * Cancels the subscription at once and removes everything: results, pod posts, photos, coach chat.
 */
export default function DeleteAccount() {
  const { me, signOut } = useAuth();
  const router = useRouter();
  const { t } = useI18n();
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const subscribed = me?.membership.state === 'subscribed' || me?.membership.state === 'past_due';
  const go = async () => {
    setBusy(true); setError(null);
    try { await api.deleteAccount(confirm); forgetVisitor(); await signOut(); router.replace('/login'); }
    catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return (
    <Screen>
      <P>{t('If you only need a break, you can pause your membership instead and keep everything.')}</P>
      <Button kind="quiet" title={t('Pause instead')} onPress={() => router.replace('/pause')} />
      <Card>
        <H2>{t('Delete everything')}</H2>
        <P>{t("This removes your account for good: your results and history, your pod posts, comments and photos, and your messages with your coach. It can't be undone.")}</P>
        {me?.features.journal ? <P>{t('Your food journal goes too, with its photos and weights.')}</P> : null}
        {subscribed ? <P>{t("Your subscription is cancelled right away, so you won't be charged again.")}</P> : null}
        <Field label={t('Type DELETE to confirm')} value={confirm} onChangeText={setConfirm} autoCapitalize="characters" autoCorrect={false} />
        <Button title={t('Delete my account')} disabled={confirm.trim().toUpperCase() !== 'DELETE'} busy={busy} onPress={() => void go()} />
        {error ? <ErrorNote message={error} /> : null}
      </Card>
      <Small>{t('Questions first? Ask in the Coach tab.')}</Small>
    </Screen>
  );
}

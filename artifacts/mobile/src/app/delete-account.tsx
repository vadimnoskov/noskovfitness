import { useState } from 'react';
import { useRouter } from 'expo-router';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button, Card, ErrorNote, Field, H2, P, Screen, Small } from '@/components/ui';

/**
 * Delete my account (decision 0036; Apple requires it in apps with sign-up). Typing DELETE guards against a slip.
 * Cancels the subscription at once and removes everything: results, pod posts, photos, coach chat.
 */
export default function DeleteAccount() {
  const { me, signOut } = useAuth();
  const router = useRouter();
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const subscribed = me?.membership.state === 'subscribed' || me?.membership.state === 'past_due';
  const go = async () => {
    setBusy(true); setError(null);
    try { await api.deleteAccount(confirm); await signOut(); router.replace('/login'); }
    catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return (
    <Screen>
      <P>If you only need a break, you can pause your membership instead and keep everything.</P>
      <Button kind="quiet" title="Pause instead" onPress={() => router.replace('/pause')} />
      <Card>
        <H2>Delete everything</H2>
        <P>This removes your account for good: your results and history, your pod posts, comments and photos, and your messages with your coach. It can't be undone.</P>
        {subscribed ? <P>Your subscription is cancelled right away, so you won't be charged again.</P> : null}
        <Field label="Type DELETE to confirm" value={confirm} onChangeText={setConfirm} autoCapitalize="characters" autoCorrect={false} />
        <Button title="Delete my account" disabled={confirm.trim().toUpperCase() !== 'DELETE'} busy={busy} onPress={() => void go()} />
        {error ? <ErrorNote message={error} /> : null}
      </Card>
      <Small>Questions first? Ask in the Coach tab.</Small>
    </Screen>
  );
}

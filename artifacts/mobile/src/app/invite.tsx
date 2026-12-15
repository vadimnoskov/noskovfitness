import { useEffect, useState } from 'react';
import { Platform, Share, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import type { MyInvite } from '@workspace/api-zod';
import { api } from '@/lib/api';
import { fonts, useTheme } from '@/lib/theme';
import { Button, Card, ErrorNote, H2, Loading, P, Screen, Small } from '@/components/ui';

/** Invite a friend: your own link; friends who join go in your pod (decision 0033). */
export default function Invite() {
  const { c } = useTheme();
  const [inv, setInv] = useState<MyInvite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => { api.myInvite().then(setInv).catch((e) => setError((e as Error).message)); }, []);
  if (!inv) return error ? <Screen><ErrorNote message={error} /></Screen> : <Loading />;
  const message = `Join me on Noskov Fitness: short home workouts by Olga, and we'd be in the same small group. ${inv.url}`;
  const share = async () => {
    if (Platform.OS === 'web') { await Clipboard.setStringAsync(message); setCopied(true); return; }
    await Share.share({ message });
  };
  return (
    <Screen>
      <P>Training is easier with a friend. Send your link: they get {inv.trialDays} days free and join your pod, so you see each other's workouts and cheer.</P>
      <Card>
        <H2>Your link</H2>
        <Text selectable style={{ fontFamily: fonts.medium, fontSize: 16, color: c.ink }}>{inv.url}</Text>
        <Button title={Platform.OS === 'web' ? (copied ? 'Copied' : 'Copy the invite') : 'Share the invite'} onPress={() => void share()} />
        {Platform.OS !== 'web' ? <Button kind="quiet" title={copied ? 'Copied' : 'Copy link'} onPress={() => void Clipboard.setStringAsync(inv.url).then(() => setCopied(true))} /> : null}
      </Card>
      <Card>
        <H2>Joined with your link</H2>
        {inv.joined.length ? <View style={{ gap: 4 }}>{inv.joined.map((n, i) => <P key={i}>• {n}</P>)}</View> : <Small>No one yet.</Small>}
      </Card>
    </Screen>
  );
}

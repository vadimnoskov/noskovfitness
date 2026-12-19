import { useEffect, useState } from 'react';
import { Platform, Share, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import type { MyInvite } from '@workspace/api-zod';
import { api } from '@/lib/api';
import { fonts, useTheme } from '@/lib/theme';
import { Button, Card, ErrorNote, H2, Loading, P, Screen, Small } from '@/components/ui';
import { useI18n } from '@/lib/i18n';
import { shareToWhatsApp } from '@/lib/whatsapp';

/**
 * Invite a friend: your own link, both get free days (0039). From Pod (or "Also add them to my Pod") the friend joins your
 * pod; otherwise they join with no pod and the coach places them (decision 0044).
 */
export default function Invite() {
  const { c } = useTheme();
  const { t } = useI18n();
  const [inv, setInv] = useState<MyInvite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const toPod = useLocalSearchParams<{ pod?: string }>().pod === '1';
  useEffect(() => { api.myInvite(toPod).then(setInv).catch((e) => setError((e as Error).message)); }, [toPod]);
  if (!inv) return error ? <Screen><ErrorNote message={error} /></Screen> : <Loading />;
  const message = inv.challenge
    ? `${t("Join me in the {name}: short workouts by Olga, 3 a week for 4 weeks, and we'd be in the same group. Free through January.", { name: t(inv.challenge.name) })} ${inv.url}`
    : toPod ? `${t("Join me on Noskov Fitness: short home workouts by Olga, and we'd be in the same small group. We both get a month free.")} ${inv.url}`
    : `${t('Join me on Noskov Fitness: short home workouts by Olga. We both get a month free.')} ${inv.url}`;
  const share = async () => {
    if (Platform.OS === 'web') { await Clipboard.setStringAsync(message); setCopied(true); return; }
    await Share.share({ message });
  };
  return (
    <Screen>
      <H2>{t('Training is more fun together. You both get a month free.')}</H2>
      <P>{toPod ? t("Send your link to a friend, your partner, anyone. They join your pod, so you see each other's workouts and cheer.")
        : t('Send your link to a friend, your partner, anyone. They get their own account, and Olga or Vadim puts them in a small group.')}</P>
      <Card>
        <H2>{t('Your link')}</H2>
        <Text selectable style={{ fontFamily: fonts.medium, fontSize: 16, color: c.ink }}>{inv.url}</Text>
        <Button title={t('Send on WhatsApp')} onPress={() => void shareToWhatsApp(message)} />
        <Button kind="quiet" title={Platform.OS === 'web' ? (copied ? t('Copied') : t('Copy the invite')) : t('Share another way')} onPress={() => void share()} />
        {Platform.OS !== 'web' ? <Button kind="quiet" title={copied ? t('Copied') : t('Copy link')} onPress={() => void Clipboard.setStringAsync(inv.url).then(() => setCopied(true))} /> : null}
      </Card>
      <Card>
        <H2>{t('Joined with your link')}</H2>
        {inv.joined.length ? <View style={{ gap: 4 }}>{inv.joined.map((n, i) => <P key={i}>• {n}</P>)}</View> : <Small>{t('No one yet.')}</Small>}
      </Card>
    </Screen>
  );
}

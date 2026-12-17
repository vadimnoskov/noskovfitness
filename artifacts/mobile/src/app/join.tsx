import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { InviteInfo } from '@workspace/api-zod';
import { api } from '@/lib/api';
import { Button, Card, H1, Loading, P, Screen, Small } from '@/components/ui';
import { EmailSignIn } from '@/components/email-sign-in';
import { useI18n } from '@/lib/i18n';

/** The page an invite link opens (/app/join?i=CODE): who invited you, then email and code. */
export default function Join() {
  const { i } = useLocalSearchParams<{ i?: string }>();
  const router = useRouter();
  const { t, tp } = useI18n();
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!i) { setError(t('This link is missing its invite code.')); return; }
    api.inviteInfo(i).then(setInfo).catch((e) => setError((e as Error).message));
  }, [i]);
  if (!info && !error) return <Loading />;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={{ height: 40 }} />
        <H1>{info?.valid && info.inviter ? t('{name} invited you', { name: info.inviter }) : 'Noskov Fitness'}</H1>
        {info?.valid ? (
          <>
            <P>{t('Short home workouts with light dumbbells, written by Olga, with a small group that cheers you on.')}{info.trialDays ? ` ${t('Your first {days} are free.', { days: tp(info.trialDays, 'day', 'days') })}` : ''}</P>
            {info.label ? <Small>{info.label}</Small> : null}
            <Card><EmailSignIn invite={i} /></Card>
            <Small>{t('Already a member? Use the email you signed up with.')}</Small>
          </>
        ) : (
          <Card>
            <P>{error ?? t('This invite link has expired. Ask the person who sent it for a new one.')}</P>
            <Button kind="quiet" title={t('I already have an account')} onPress={() => router.replace('/login')} />
          </Card>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

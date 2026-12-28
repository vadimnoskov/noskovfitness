import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { InviteInfo } from '@workspace/api-zod';
import { cameWithInvite } from '@/lib/activity';
import { api } from '@/lib/api';
import { Button, Card, H1, Loading, P, Screen, Small } from '@/components/ui';
import { EmailSignIn } from '@/components/email-sign-in';
import { useI18n } from '@/lib/i18n';
import { fonts, useTheme } from '@/lib/theme';

/** Billing starts on trialEnd: the last free day is the day before. */
const lastFree = (trialEnd: string) => { const d = new Date(`${trialEnd}T12:00:00`); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10); };
const nice = (d: string, locale: string, weekday = false) => new Date(`${d}T12:00:00`).toLocaleDateString(locale, { ...(weekday ? { weekday: 'short' } : {}), month: 'long', day: 'numeric' });

/**
 * A challenge link (decision 0039): what it is, what it costs ($0 today), then email; card details come next on Stripe.
 * The WhatsApp group's link (decision 0048) asks for no card and says so.
 */
function ChallengeJoin({ info, invite }: { info: InviteInfo; invite: string }) {
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const ch = info.challenge!;
  const row = (left: string, right: string, strong?: boolean) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 6 }}>
      <Text style={{ flex: 1, fontFamily: strong ? fonts.bold : fonts.body, fontSize: 16, color: c.ink }}>{left}</Text>
      <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: strong ? c.accentSoftInk : c.ink }}>{right}</Text>
    </View>
  );
  return (
    <>
      <Text style={{ fontFamily: fonts.display, fontSize: 24, color: c.ink }}>{t(ch.name)}</Text>
      <P>{t('{start} to {end}: 3 workouts a week, any days, with the group cheering you on. Finish all 12 and get a gift from Olga.', { start: nice(ch.start, locale, true), end: nice(ch.end, locale, true) })}</P>
      <Card>
        {row(t('Today'), '$0', true)}
        {ch.trialEnd ? row(t('Free until'), nice(lastFree(ch.trialEnd), locale)) : null}
        {info.noCard && ch.trialEnd ? row(t('Card'), t('Not needed')) : null}
        {info.noCard && ch.trialEnd ? null : ch.trialEnd ? row(t('From {date}', { date: nice(ch.trialEnd, locale) }), t(ch.priceLabel)) : row(t('After the free days'), t(ch.priceLabel))}
        <Small>{info.noCard && ch.trialEnd
          ? t("Want to keep training after that? Add a card later and it's {price} from {date}. We'll email you a reminder. If you don't, nothing is charged.", { price: t(ch.priceLabel.replace(/^Founding member, /, '')), date: nice(ch.trialEnd, locale) })
          : t("We'll email you a reminder before the first payment. Cancel any time in the app.")}</Small>
      </Card>
      <Card><EmailSignIn invite={invite} /></Card>
      {info.noCard ? null : <Small>{t("Next: your card on Stripe's secure page. Nothing is charged today.")}</Small>}
    </>
  );
}

/** The page an invite link opens (/app/join?i=CODE): who invited you, then email and code. */
export default function Join() {
  const { i } = useLocalSearchParams<{ i?: string }>();
  const router = useRouter();
  const { t, tp } = useI18n();
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!i) { setError(t('This link is missing its invite code.')); return; }
    cameWithInvite(i);
    api.inviteInfo(i).then(setInfo).catch((e) => setError((e as Error).message));
  }, [i]);
  if (!info && !error) return <Loading />;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={{ height: 40 }} />
        <H1>{info?.valid && info.inviter ? t('{name} invited you', { name: info.inviter }) : 'Noskov Fitness'}</H1>
        {info?.valid && info.challenge ? <ChallengeJoin info={info} invite={i!} /> : info?.valid ? (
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

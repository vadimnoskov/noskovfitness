import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import type { AppJournal } from '@workspace/api-zod';
import { api, localDate } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { cached, remember, useLive } from '@/lib/live';
import { Card, ErrorNote, H2, Loading, P, Screen, Small } from '@/components/ui';
import { Link } from '@/components/journal/entry';
import { GOAL, BalanceGraph, BalanceProgress, useBalanceWords } from '@/components/journal/balance';

/** The full graph (decision 0056): where you are, what it needs from you, and how to read it. No numbers. */
export default function Balance() {
  const { me } = useAuth();
  const { t, locale } = useI18n();
  const router = useRouter();
  const key = `journal:${localDate()}`;
  const [data, setData] = useState<AppJournal | null>(() => cached<AppJournal>(key) ?? null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => { try { const j = await api.journal(localDate()); remember(key, j); setData(j); setError(null); } catch (e) { setError((e as Error).message); } }, [key]);
  useLive(load);
  const say = useBalanceWords(data?.coachName ?? '', !!data?.test);
  if (me && !me.features.journal) return <Redirect href="/" />;
  if (!data) return error ? <Screen><ErrorNote message={error} onRetry={() => void load()} /></Screen> : <Loading />;
  const b = data.balance;
  // Switched off by the coach while this page was open.
  if (!b) return <Redirect href="/journal" />;
  const { title, text } = say(b), first = b.points[0]?.date, resting = b.state === 'resting', waiting = b.state === 'gathering';
  const date = (d: string, plus = 0) => new Date(Date.parse(`${d}T12:00:00`) + plus * 86400000).toLocaleDateString(locale, { month: 'short', day: 'numeric' });
  return (
    <Screen>
      {error ? <ErrorNote message={error} /> : null}
      <Card>
        {resting ? null : <BalanceGraph b={b} />}
        {!resting && first ? <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Small style={{ fontSize: 14 }}>{date(first)}</Small><Small style={{ fontSize: 14 }}>{date(first, b.days - 1)}</Small></View> : null}
        {!resting && b.goal ? <Small style={{ fontSize: 14 }}>{t(GOAL[b.goal])}</Small> : null}
        <H2>{title}</H2>
        {text ? <P>{text}</P> : null}
        {waiting ? <><BalanceProgress label={t('Full days')} n={b.fullDays} of={b.needFullDays} /><BalanceProgress label={t('Weigh-ins')} n={b.weighIns} of={b.needWeighIns} /></> : null}
      </Card>
      {!resting && b.state !== 'ready' ? (
        <Card>
          <H2>{t('What it needs from you')}</H2>
          <P>{t('Your weight, three or more mornings a week.')}</P>
          <P>{t('One tap on "That\'s everything I ate today", most evenings. Missed days are fine, nothing starts over.')}</P>
        </Card>
      ) : null}
      {!resting && !waiting ? (
        <Card>
          <H2>{t('How to read it')}</H2>
          <P>{t('The dotted line is your average over seven days. Small dots are single days, so one big dinner moves the line only a little.')}</P>
          <P>{t("A day you didn't mark as full is left out, not counted as eating less.")}{b.goal ? ` ${data.test ? t('The outlined band is your goal.') : t('The outlined band is the goal you set with {coach}.', { coach: data.coachName })}` : ''}</P>
          <Small>{t('It is an estimate from what you write and what you weigh. It changes once a day, in the morning.')}</Small>
        </Card>
      ) : null}
      {resting ? null : <View style={{ alignItems: 'center' }}><Link title={t('Change the colors')} tone="mute" onPress={() => router.push('/journal-settings')} /></View>}
    </Screen>
  );
}

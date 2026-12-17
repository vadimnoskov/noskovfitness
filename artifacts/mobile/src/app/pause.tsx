import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { PauseStatus } from '@workspace/api-zod';
import { api, localDate } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fonts, useTheme } from '@/lib/theme';
import { Button, Card, ErrorNote, H2, Loading, P, Screen, Small } from '@/components/ui';
import { useI18n } from '@/lib/i18n';

const CHOICES = [[14, '2 weeks'], [30, '1 month'], [60, '2 months'], [90, '3 months']] as const;
const nice = (d: string, locale: string) => new Date(`${d}T12:00:00`).toLocaleDateString(locale, { weekday: 'long', month: 'long', day: 'numeric' });

/** Pause membership (decision 0032): up to 3 months in any 12, starting today. */
export default function Pause() {
  const { refresh } = useAuth();
  const { c } = useTheme();
  const router = useRouter();
  const { t, locale } = useI18n();
  const today = localDate();
  const [s, setS] = useState<PauseStatus | null>(null);
  const [days, setDays] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api.pause(today).then(setS).catch((e) => setError((e as Error).message)); }, [today]);
  const act = async (input: { days?: number; end?: boolean }) => {
    setBusy(true); setError(null);
    try { setS(await api.setPause({ date: today, ...input })); await refresh(); if (input.end) router.back(); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  if (!s) return error ? <Screen><ErrorNote message={error} /></Screen> : <Loading />;
  const back = (n: number) => { const d = new Date(`${today}T12:00:00`); d.setDate(d.getDate() + n); return localDate(d); };
  return (
    <Screen>
      {s.current ? (
        <Card tone="teal">
          <H2>{t("You're on a pause")}</H2>
          <P>{t('Until {date}. Your results, pod and coach chat are all kept.', { date: nice(s.current.ends, locale) })}</P>
          <Button kind="teal" title={t("I'm back, end the pause")} busy={busy} onPress={() => void act({ end: true })} />
        </Card>
      ) : (
        <>
          <P>{t('Life happens: travel, an injury, a busy season. Take a break of up to 3 months in any 12, and come back to everything as you left it.')}</P>
          <Card>
            <H2>{t('How long?')}</H2>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {CHOICES.map(([n, label]) => {
                const off = n > s.leftDays, on = days === n;
                return (
                  <Pressable key={n} disabled={off} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: off }} onPress={() => setDays(n)}
                    style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 999, borderWidth: 1.5, borderColor: on ? c.teal : c.line, backgroundColor: on ? c.tealSoft : c.card, opacity: off ? 0.4 : 1 }}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: on ? c.tealInk : c.ink }}>{t(label)}</Text>
                  </Pressable>
                );
              })}
            </View>
            {days ? <P>{t("Starts today. You're back on {date}, or sooner: end it any time.", { date: nice(back(days), locale) })}</P> : null}
            <Small>{t('{left} of {max} pause days left in the last 12 months.', { left: s.leftDays, max: s.maxDays })}</Small>
            <Button title={t('Pause my membership')} disabled={!days} busy={busy} onPress={() => days && void act({ days })} />
          </Card>
          <Small>{t('Your subscription pauses too once payments are set up.')}</Small>
        </>
      )}
      {error ? <ErrorNote message={error} /> : null}
    </Screen>
  );
}

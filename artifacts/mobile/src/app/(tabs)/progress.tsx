import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import type { AppProgress } from '@workspace/api-zod';
import { api, localDate } from '@/lib/api';
import { fonts, useTheme } from '@/lib/theme';
import { Button, Card, ErrorNote, H1, H2, Screen, Small } from '@/components/ui';
import { useI18n } from '@/lib/i18n';

const shortIn = (locale: string) => (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(locale, { month: 'short', day: 'numeric' });

/**
 * Progress (decision 0016: wins with evidence, not a fixed claim): days trained, weeks in a row, the last six weeks,
 * workouts that got better since the first time (first → best, with dates), and benchmarks. Rest days never break a run.
 */
export default function Progress() {
  const router = useRouter();
  const { c } = useTheme();
  const { t, tp, locale } = useI18n();
  const short = shortIn(locale);
  const [p, setP] = useState<AppProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const today = localDate();
  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try { setP(await api.progress(today)); } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }, [today]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const stat = (n: number, label: string, tone?: 'accent') => (
    <View style={{ flex: 1, backgroundColor: tone ? c.accentSoft : c.card, borderRadius: 16, borderWidth: tone ? 0 : 1, borderColor: c.line, padding: 12, gap: 2 }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 26, color: tone ? c.accentSoftInk : c.ink }}>{n}</Text>
      <Text style={{ fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: tone ? c.accentSoftInk : c.mute }}>{label}</Text>
    </View>
  );
  const row = (key: string, left: string, sub: string, right: string, onPress?: () => void) => (
    <Pressable key={key} onPress={onPress} accessibilityRole={onPress ? 'link' : undefined}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.sand, minHeight: 48 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonts.medium, fontSize: 16, color: c.ink }}>{left}</Text>
        {sub ? <Small>{sub}</Small> : null}
      </View>
      <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: c.ink, fontVariant: ['tabular-nums'] }}>{right}</Text>
    </Pressable>
  );

  return (
    <Screen refreshing={loading} onRefresh={load}>
      <H1>{t('Progress')}</H1>
      {error ? <ErrorNote message={error} onRetry={load} /> : null}
      {p ? (
        <>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {stat(p.last30, t('days trained in the last 30'))}
            {stat(p.weeksInARow, t('weeks in a row, 3+ days'), 'accent')}
            {stat(p.total, t('results logged'))}
          </View>

          <Card>
            <H2>{t('Weeks trained')}</H2>
            <View style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ width: 64 }} />
                {t('M T W T F S S').split(' ').map((d, i) => <Text key={i} style={{ flex: 1, textAlign: 'center', fontFamily: fonts.medium, fontSize: 12, color: c.mute }}>{d}</Text>)}
              </View>
              {p.weeks.map((w) => (
                <View key={w.start} style={{ flexDirection: 'row', alignItems: 'center' }} accessibilityLabel={t('Week of {date}: trained {days}', { date: short(w.start), days: tp(w.days.filter(Boolean).length, 'day', 'days') })}>
                  <Text style={{ width: 64, fontFamily: fonts.body, fontSize: 12, color: c.mute }}>{short(w.start)}</Text>
                  {w.days.map((on, i) => {
                    const d = new Date(`${w.start}T12:00:00`); d.setDate(d.getDate() + i);
                    const isToday = localDate(d) === today;
                    return (
                      <View key={i} style={{ flex: 1, alignItems: 'center' }}>
                        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: on ? c.teal : c.sand, borderWidth: isToday ? 2 : 0, borderColor: c.accent }} />
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>
            <Small>{t('Rest days never break your run of weeks.')}</Small>
          </Card>

          <Card>
            <H2>{t('Getting better')}</H2>
            <Small>{t('Workouts you have done more than once: the first time, then your best.')}</Small>
            {p.better.length ? p.better.map((b) => row(b.workoutId, b.title, `${short(b.first.date)} → ${short(b.best.date)} · ${tp(b.times, 'time', 'times')}`, `${b.first.score} → ${b.best.score}`, () => router.push(`/workout/${b.workoutId}`)))
              : <Small style={{ marginTop: 4 }}>{t("Do a workout a second time and you'll see how you improved here.")}</Small>}
          </Card>

          {p.benchmarks.length ? (
            <Card>
              <H2>{t('Benchmarks')}</H2>
              {p.benchmarks.map((b) => row(b.workoutId, b.title, `${short(b.best.date)}${b.times > 1 ? ` · ${tp(b.times, 'time', 'times')}` : ''}`, b.best.score, () => router.push(`/workout/${b.workoutId}`)))}
            </Card>
          ) : null}

          <Button kind="quiet" title={t('All my workouts')} onPress={() => router.push('/history')} />
        </>
      ) : null}
    </Screen>
  );
}

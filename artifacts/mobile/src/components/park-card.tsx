/**
 * Profile → "I come to Olga's Sunday park workouts" (decision 0047), for challenge members only. On: Sunday shows the
 * coach's park workout; off: Sunday is a rest day. Today is fetched again after a change (the cache is cleared).
 */
import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import type { AppToday } from '@workspace/api-zod';
import { api, localDate } from '@/lib/api';
import { cached, forgetAll } from '@/lib/live';
import { fonts, useTheme } from '@/lib/theme';
import { Card, H2, Small } from '@/components/ui';
import { useI18n } from '@/lib/i18n';

export function ParkCard() {
  const { c } = useTheme();
  const { t } = useI18n();
  const today = localDate();
  const [on, setOn] = useState<boolean | null>(() => {
    const ch = cached<AppToday>(`today:${today}`)?.challenge;
    return ch ? !!ch.sundayPark : null;
  });
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api.today(today).then((d) => setOn(d.challenge ? !!d.challenge.sundayPark : null)).catch(() => undefined); }, [today]);
  if (on === null) return null;
  const change = async (v: boolean) => {
    setError(null); setOn(v);
    try { setOn((await api.setPark(v)).on); forgetAll(); }
    catch (e) { setOn(!v); setError((e as Error).message); }
  };
  return (
    <Card>
      <H2>{t('Sunday park')}</H2>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
        <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 16, color: c.ink }}>{t("I come to Olga's Sunday park workouts")}</Text>
        <Switch accessibilityLabel={t("I come to Olga's Sunday park workouts")} value={on} onValueChange={(v) => void change(v)} trackColor={{ true: c.teal, false: c.line }} />
      </View>
      <Small>{on ? t("Sunday shows the park workout. It counts for the challenge.") : t('Sunday is a rest day. Do your challenge workouts on the other days.')}</Small>
      {error ? <Small style={{ color: c.danger }}>{error}</Small> : null}
    </Card>
  );
}

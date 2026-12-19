/**
 * Profile → Workout details (decision 0046): how much of the warm-up, stimulus and plan Today shows. Each row is
 * Default (the coach's choice for you, else your program's), Full, Simple or Off. Server side: decision 0045.
 */
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import type { DetailLevel, DetailView } from '@workspace/api-zod';
import { api } from '@/lib/api';
import { fonts, useTheme } from '@/lib/theme';
import { Card, H2, Seg, Small } from '@/components/ui';
import { useI18n } from '@/lib/i18n';

type Key = 'warmUp' | 'stimulus' | 'plan';
type Choice = DetailLevel | 'default';

export function DetailsCard() {
  const { c } = useTheme();
  const { t } = useI18n();
  const [view, setView] = useState<DetailView | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api.details().then(setView).catch(() => undefined); }, []);
  if (!view) return null;
  const name: Record<DetailLevel, string> = { full: t('Full'), simple: t('Simple'), off: t('Off') };
  const rows: { key: Key; title: string; hint: string }[] = [
    { key: 'warmUp', title: t('Warm-up'), hint: t('Simple: general and specific warm-up, no skill practice.') },
    { key: 'stimulus', title: t('Stimulus'), hint: t('Simple: one line on how it should feel.') },
    { key: 'plan', title: t('Plan for today'), hint: t("Simple: only today's goal.") },
  ];
  const choose = async (key: Key, v: Choice) => {
    const before = view;
    setError(null);
    setView({ ...view, mine: { ...(view.mine ?? {}), [key]: v === 'default' ? undefined : v } });
    try { setView(await api.setDetails({ [key]: v === 'default' ? null : v })); }
    catch (e) { setView(before); setError((e as Error).message); }
  };
  return (
    <Card>
      <H2>{t('Workout details')}</H2>
      <Small>{t('How much of the warm-up, stimulus and plan you see with each workout.')}</Small>
      {rows.map((r) => {
        const fallback = view.coach?.[r.key] ?? view.program[r.key];
        const value: Choice = view.mine?.[r.key] ?? 'default';
        return (
          <View key={r.key} style={{ gap: 6, marginTop: 4 }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 16, color: c.ink }}>{r.title}</Text>
            <Seg<Choice> label={r.title} value={value} onChange={(v) => void choose(r.key, v)}
              options={[{ value: 'default', label: t('Default') }, { value: 'full', label: name.full }, { value: 'simple', label: name.simple }, { value: 'off', label: name.off }]} />
            <Small>{t('Default for you: {level}.', { level: name[fallback] })} {r.hint}</Small>
          </View>
        );
      })}
      {error ? <Small style={{ color: c.danger }}>{error}</Small> : null}
    </Card>
  );
}

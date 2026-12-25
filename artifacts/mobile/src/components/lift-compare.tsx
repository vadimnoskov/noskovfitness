import { Text, View } from 'react-native';
import type { AppResult } from '@workspace/api-zod';
import { fonts, useTheme } from '@/lib/theme';
import { Card, H2, P, Small } from '@/components/ui';
import { SetRow } from '@/components/lift-clock';
import { dateWithYear } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { clockText, liftFacts, setText } from '@/lib/lifting';

/**
 * The last two heavy days with recorded sets, side by side (decision 0062): the jumps and rests that led to each top
 * weight, and what was different. One recorded day shows on its own. It states numbers, not advice: two days prove little.
 */
export function LiftCompare({ results, units }: { results: AppResult[]; units: 'lb' | 'kg' }) {
  const { c } = useTheme();
  const { t: tx, tp } = useI18n();
  const days = results.filter((r) => r.sets?.length).slice(0, 2).map((r) => ({ r, sets: r.sets!, f: liftFacts(r.sets!) }));
  if (!days.length) return null;
  const facts: [string, (string | null)[]][] = days.length < 2 ? [] : [
    [tx('Average rest before the last 3 sets up to the top'), days.map((d) => (d.f.nearRestSec !== null ? clockText(d.f.nearRestSec) : null))],
    [tx('Last jump to the top weight'), days.map((d) => (d.f.lastJump !== null ? `${d.f.lastJump > 0 ? '+' : ''}${d.f.lastJump} ${units}` : null))],
    [tx('Missed sets'), days.map((d) => String(d.f.misses))],
  ];
  const shown = facts.filter(([, v]) => v.every((x) => x !== null));
  return (
    <>
      <H2>{days.length > 1 ? tx('Your last two, set by set') : tx('Set by set')}</H2>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
        {days.map(({ r, sets, f }) => {
          const topAt = sets.findIndex((s) => !s.missed && s.load === f.top);
          return (
            <Card key={r.id} style={{ flex: 1, padding: 12, gap: 2 }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 26, color: c.ink }}>{f.top} {units}</Text>
              <Small>{dateWithYear(r.date)}</Small>
              <Small style={{ marginBottom: 6 }}>{tp(f.count, 'set', 'sets')}{f.totalSec !== null ? ` · ${tx('{n} min', { n: Math.round(f.totalSec / 60) })}` : ''}</Small>
              {sets.map((s, i) => <SetRow key={i} small text={setText(s)} set={s} top={i === topAt} />)}
            </Card>
          );
        })}
      </View>
      {shown.length ? (
        <Card>
          <H2>{tx('What was different')}</H2>
          {shown.map(([label, v]) => (
            <View key={label} style={{ gap: 2 }}><Small>{label}</Small><P>{v[0]} · {tx('before: {x}', { x: v[1]! })}</P></View>
          ))}
        </Card>
      ) : null}
    </>
  );
}

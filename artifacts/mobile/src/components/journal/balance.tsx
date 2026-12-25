/**
 * "Your balance" (decision 0056): warm at the top for eating more than you use, cool at the bottom for less, and no
 * number anywhere. Every full day and weigh-in adds color; after about a week the line starts.
 */
import { useId, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import type { AppBalance } from '@workspace/api-zod';
import { fonts, useTheme } from '@/lib/theme';
import { useI18n } from '@/lib/i18n';
import { Card, H2, P, Small } from '@/components/ui';

type Hex5 = [string, string, string, string, string];
const PALETTE: Record<'day' | 'night', Record<'green' | 'cream' | 'grey', Hex5>> = {
  day: { green: ['#F5A23C', '#F0CF6A', '#A5D08F', '#8CC9BC', '#6FA8DC'], cream: ['#F5A23C', '#F6CB92', '#F6EFE1', '#B3CBDF', '#6FA8DC'], grey: ['#D2CCC3', '#E0DBD3', '#EDE9E2', '#DFDDD9', '#CFCFCD'] },
  night: { green: ['#B9702A', '#8A7432', '#4F7F4A', '#3E7271', '#2F6494'], cream: ['#B9702A', '#89613A', '#5A5146', '#455B6D', '#2F6494'], grey: ['#45413D', '#3A3734', '#2F2C2A', '#2A2826', '#262422'] },
};
const mix = (a: string, b: string, k: number) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;
export const GOAL = { lose: 'Outlined: your goal, lose body fat slowly', stay: 'Outlined: your goal, stay', gain: 'Outlined: your goal, gain slowly' } as const;

export function BalanceGraph({ b, small }: { b: AppBalance; small?: boolean }) {
  const { dark } = useTheme();
  const { t } = useI18n();
  const id = `z${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [W, setW] = useState(0);
  const { title } = useBalanceWords('')(b);
  const H = small ? 112 : 300, set = PALETTE[dark ? 'night' : 'day'], ink = dark ? '#FFFFFF' : '#1A1A1A';
  const colors = set[b.colors].map((p, i) => mix(set.grey[i]!, p, b.strength));
  const x = (i: number) => 14 + ((W - 28) * i) / (b.days - 1), y = (v: number) => H / 2 - v * (H / 2) * 0.94;
  const waiting = b.state === 'gathering', sided = b.state !== 'pattern' && !(b.state === 'fading' && !b.zone), last = b.points.reduce((a, p, i) => (p.line !== null ? i : a), -1);
  const words = (text: string, at: number) => <SvgText x={14} y={at} fontFamily={fonts.medium} fontSize={14} fill={ink}>{text}</SvgText>;
  const band = b.band && !(small && waiting) ? b.band : null;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${t('Graph: warm at the top for eating more than you use, blue at the bottom for eating less.')} ${title}`} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} style={{ height: H, borderRadius: 14, overflow: 'hidden' }}>
      {W > 0 ? (
        <Svg width={W} height={H}>
          <Defs><LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">{colors.map((c, i) => <Stop key={i} offset={i / 4} stopColor={c} />)}</LinearGradient></Defs>
          <Rect width={W} height={H} fill={`url(#${id})`} />
          {band ? <Rect x={5} y={y(band.high)} width={W - 10} height={y(band.low) - y(band.high)} rx={9} fill="#FFFFFF" fillOpacity={dark ? 0.07 : 0.28} stroke={ink} strokeOpacity={waiting ? 0.3 : 0.75} strokeWidth={1.5} /> : null}
          {small ? null : words(t(sided ? 'Eating more than you use' : 'Higher than your usual'), 24)}
          {small ? null : words(t(sided ? 'Eating less than you use' : 'Lower than your usual'), H - 13)}
          {/* In the middle: these only mark the days, a side isn't known yet. */}
          {waiting ? b.points.map((p, i) => <Circle key={p.date} cx={x(i)} cy={H / 2} r={small ? 2.3 : 2.7} fill={p.full ? ink : 'none'} fillOpacity={0.55} stroke={ink} strokeOpacity={0.55} />) : null}
          {small ? null : b.points.map((p, i) => (p.day !== null ? <Circle key={p.date} cx={x(i)} cy={y(p.day)} r={3} fill={ink} fillOpacity={0.25} /> : null))}
          {b.points.map((p, i) => (p.line !== null ? <Circle key={p.date} cx={x(i)} cy={y(p.line)} r={small ? 1.9 : 2.7} fill={ink} /> : null))}
          {last >= 0 && b.state !== 'fading' ? <Circle cx={x(last)} cy={y(b.points[last]!.line!)} r={small ? 6 : 8} fill={ink} stroke={dark ? '#0B0B0B' : '#FFFFFF'} strokeWidth={3} /> : null}
        </Svg>
      ) : null}
    </View>
  );
}

const NOW = { much_less: 'Quite a bit less than you use', less: 'A little less than you use', even: 'About as much as you use', more: 'A little more than you use', much_more: 'Quite a bit more than you use' } as const;
const PROBABLY = { much_less: 'You probably eat quite a bit less than you use.', less: 'You probably eat a little less than you use.', even: 'You are probably close to even.', more: 'You probably eat a little more than you use.', much_more: 'You probably eat quite a bit more than you use.' } as const;
const BAND = { below: 'That is below the band you set with {coach}.', in: 'That is inside the band you set with {coach}.', above: 'That is above the band you set with {coach}.' } as const;

/** For someone who chose their goal themselves (decision 0057). */
const OWN_BAND = { below: 'That is below your goal.', in: 'That is inside your goal.', above: 'That is above your goal.' } as const;
/** What the graph says, in words: the same for the small card, the full page and a screen reader. */
export function useBalanceWords(coach: string, own = false) {
  const { t } = useI18n();
  return (b: AppBalance): { title: string; text: string } => {
    if (own && b.state === 'resting' && b.resting === 'little_food') return { title: t('Please eat something today'), text: t('Several days had very little food, so the graph and the ideas are paused. {coach} knows and will contact you. If you feel faint or unwell, call your doctor or 911.', { coach }) };
    if (b.state === 'resting') return { title: t('Talk with {coach} first', { coach }), text: b.resting === 'little_food' ? t('The graph is resting for now. The last days had very little food, and {coach} can see that. Please eat something, even something simple.', { coach })
      : b.resting === 'fast_loss' ? t('The graph is resting for now. Your weight went down fast, and {coach} can see that. Please eat enough.', { coach }) : t('The graph is resting for now, until you and {coach} have talked.', { coach }) };
    if (b.state === 'gathering') return { title: b.fullDays + b.weighIns ? t('Your colors are growing') : t('Still getting to know you'), text: `${t("It's too early to tell if you eat more than you use, less, or about the same. For now the dots only mark your days.")} ${t('Every full day and every weigh-in adds color. After {days} full days and {weighIns} weigh-ins your own line starts.', { days: b.needFullDays, weighIns: b.needWeighIns })}` };
    if (b.state === 'fading') return { title: t('The colors are fading'), text: t("There were too few full days or weigh-ins lately, so we can't say where you are now. A few of each bring the colors back.") };
    if (b.state === 'pattern' || !b.zone) return { title: t('Your pattern so far'), text: t('It shows which days were higher or lower than your usual. Keep weighing in: around week three it starts to show if you eat more or less than you use.') };
    const zone = b.zone;
    if (b.state === 'early') return { title: t('Taking shape'), text: `${t(PROBABLY[zone])} ${t('This is an early guess, and it gets surer with every full day.')}` };
    return { title: t(NOW[zone]), text: [b.place ? t((own ? OWN_BAND : BAND)[b.place], { coach }) : '', zone === 'much_less' ? t("Please don't eat less than this. A little more is a good idea.") : ''].filter(Boolean).join(' ') };
  };
}

/** The small card in Food. The whole card opens the full graph. */
export function BalanceCard({ b, coach, own, onOpen }: { b: AppBalance; coach: string; own?: boolean; onOpen: () => void }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const { title, text } = useBalanceWords(coach, own)(b);
  if (b.state === 'resting') return <Card tone={own ? 'accent' : undefined}><H2>{own ? title : t('Your balance')}</H2><P>{text}</P></Card>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${t('Your balance')}. ${title}. ${t('Open')}`} onPress={onOpen}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><View style={{ flex: 1 }}><H2>{t('Your balance')}</H2></View><Text style={{ fontFamily: fonts.bold, fontSize: 15, color: c.teal }}>{t('Open')}</Text></View>
        <BalanceGraph b={b} small />
        <P>{b.state === 'gathering' ? t('{n} of {of} full days, {w} of {wOf} weigh-ins. Each one adds color.', { n: Math.min(b.fullDays, b.needFullDays), of: b.needFullDays, w: Math.min(b.weighIns, b.needWeighIns), wOf: b.needWeighIns }) : `${title}.`}</P>
      </Card>
    </Pressable>
  );
}

export function BalanceProgress({ label, n, of }: { label: string; n: number; of: number }) {
  const { c } = useTheme();
  const { t } = useI18n();
  return (
    <View style={{ gap: 5 }} accessible accessibilityLabel={`${label}: ${t('{n} of {of}', { n: Math.min(n, of), of })}`}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Small style={{ fontSize: 14 }}>{label}</Small><Small style={{ fontSize: 14 }}>{t('{n} of {of}', { n: Math.min(n, of), of })}</Small></View>
      <View style={{ height: 9, borderRadius: 9, backgroundColor: c.sand, overflow: 'hidden' }}><View style={{ height: 9, borderRadius: 9, backgroundColor: c.teal, width: `${Math.min(100, (n / of) * 100)}%` }} /></View>
    </View>
  );
}

/** A strip of the colors, for choosing between them in the settings. */
export function BalanceColors({ colors }: { colors: 'green' | 'cream' }) {
  const { dark } = useTheme();
  const id = `s${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <View style={{ height: 56, borderRadius: 12, overflow: 'hidden' }}>
      <Svg width="100%" height={56}><Defs><LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">{PALETTE[dark ? 'night' : 'day'][colors].map((c, i) => <Stop key={i} offset={i / 4} stopColor={c} />)}</LinearGradient></Defs><Rect width="100%" height={56} fill={`url(#${id})`} /></Svg>
    </View>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useScreenOn } from '@/lib/keep-awake';
import { logTarget, setLogTarget } from '@/lib/log-target';
import { fonts, useTheme } from '@/lib/theme';
import { Button, ErrorNote, Screen, Small } from '@/components/ui';
import { DemoStrip } from '@/components/demos';
import { useI18n } from '@/lib/i18n';

const clock = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};

/**
 * The workout in progress ("Let's go" on Today): a big clock (counts up, or down for an AMRAP or EMOM), the movements to
 * tap off as you go, a rounds counter when the workout has rounds, then "Finish and log" with the time filled in.
 * The screen stays on (decision 0016).
 */
export default function Session() {
  useScreenOn();
  const t = logTarget();
  const router = useRouter();
  const { c } = useTheme();
  const { t: tx } = useI18n();
  const [base, setBase] = useState(0); // seconds counted before the last start
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [, tick] = useState(0);
  const [done, setDone] = useState<Record<number, boolean>>({});
  const [rounds, setRounds] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const running = startedAt !== null;
  const elapsed = base + (running ? (Date.now() - startedAt) / 1000 : 0);
  const down = t?.countdownMin ? t.countdownMin * 60 : null;
  const over = down !== null && elapsed >= down;

  useEffect(() => {
    if (!running) return;
    timer.current = setInterval(() => tick((n) => n + 1), 250);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [running]);
  // A countdown stops on its own at zero.
  useEffect(() => { if (running && over && down !== null) { setBase(down); setStartedAt(null); } }, [running, over, down]);

  if (!t) return <Screen><ErrorNote message={tx('Open a workout from Today first.')} /></Screen>;

  const [head, ...rest] = t.lines;
  const headIsTitle = !!head && /:$/.test(head.trim());
  const steps = headIsTitle ? rest : t.lines;
  const hasRounds = t.log.scoreType === 'rounds-reps' || /\brounds?\b/i.test(head ?? '');
  const cap = t.log.capMin;

  const toggleClock = () => {
    if (running) { setBase(elapsed); setStartedAt(null); }
    else if (!over) setStartedAt(Date.now());
  };
  const finish = () => {
    const sec = Math.round(down !== null ? Math.min(elapsed, down) : elapsed);
    setLogTarget({ ...t, prefill: { timeSec: sec || undefined, rounds: rounds || undefined } });
    router.replace('/log');
  };
  const shown = down !== null ? down - elapsed : elapsed;

  return (
    <Screen>
      <Stack.Screen options={{ title: t.title }} />
      <View style={{ alignItems: 'center', gap: 2 }}>
        <Text accessibilityRole="timer" accessibilityLabel={`${down !== null ? tx('Time left') : tx('Time')} ${clock(shown)}`}
          style={{ fontFamily: fonts.bold, fontSize: 72, lineHeight: 84, color: over ? c.accent : c.ink, fontVariant: ['tabular-nums'] }}>{over ? tx('Time!') : clock(shown)}</Text>
        <Small>{down !== null ? tx('{n} min on the clock', { n: t.countdownMin! }) : cap ? tx('Time cap {cap}:00', { cap }) : tx('Counts up')} · {tx('the screen stays on')}</Small>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button style={{ flex: 2 }} kind={running ? 'quiet' : 'primary'} title={running ? tx('Pause') : over ? tx('Done') : elapsed ? tx('Resume') : tx('Start clock')} disabled={over} onPress={toggleClock} />
        {!running && elapsed > 0 ? <Button style={{ flex: 1 }} kind="quiet" title={tx('Reset')} onPress={() => { setBase(0); setDone({}); setRounds(0); }} /> : null}
      </View>

      {headIsTitle ? <Text style={{ fontFamily: fonts.display, fontSize: 20, color: c.ink }}>{head}</Text> : null}
      <Small>{tx('Tap a movement when you finish it.')}</Small>
      <View style={{ gap: 8 }}>
        {steps.map((l, i) => {
          const on = !!done[i];
          const next = !on && steps.findIndex((_, k) => !done[k]) === i;
          return (
            <Pressable key={i} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setDone((d) => ({ ...d, [i]: !d[i] }))}
              style={{ minHeight: 56, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10,
                backgroundColor: on ? c.tealSoft : c.card, borderWidth: 2, borderColor: next && (running || elapsed > 0) ? c.accent : on ? 'transparent' : c.line }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 18, width: 22, color: on ? c.teal : c.mute }}>{on ? '✓' : '○'}</Text>
              <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 17, lineHeight: 23, color: on ? c.tealInk : c.ink }}>{l}</Text>
            </Pressable>
          );
        })}
      </View>

      {hasRounds ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.card, borderRadius: 16, borderWidth: 1, borderColor: c.line, padding: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: c.ink }}>{tx('Rounds done')}</Text>
            <Small>{tx('Tap + at the end of each round.')}</Small>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={tx('One round less')} onPress={() => setRounds((r) => Math.max(0, r - 1))}
            style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.sand, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 22, color: c.ink }}>−</Text>
          </Pressable>
          <Text accessibilityLiveRegion="polite" style={{ fontFamily: fonts.bold, fontSize: 28, minWidth: 36, textAlign: 'center', color: c.ink }}>{rounds}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={tx('One more round')} onPress={() => { setRounds((r) => r + 1); setDone({}); }}
            style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 26, color: c.accentInk }}>+</Text>
          </Pressable>
        </View>
      ) : null}

      <DemoStrip demos={t.demos} />
      <Button kind="teal" title={tx('Finish and log')} onPress={finish} />
    </Screen>
  );
}

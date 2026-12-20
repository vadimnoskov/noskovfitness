import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View, type ScrollViewInstance } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useScreenOn } from '@/lib/keep-awake';
import { logTarget, setLogTarget } from '@/lib/log-target';
import { fonts, useTheme } from '@/lib/theme';
import { Button, ErrorNote, Screen, Small } from '@/components/ui';
import { DemoStrip } from '@/components/demos';
import { Confetti } from '@/components/confetti';
import { beep, unlockSound } from '@/lib/beep';
import { useI18n } from '@/lib/i18n';
import { TabataClock, tabataSets } from '@/components/tabata-clock';

const clock = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};

/** How many times the movement list is done: "3 rounds for time of:" = 3, "21-15-9 reps, for time of:" = 3. */
export function roundsIn(head: string | undefined): number | null {
  if (!head || /as many|amrap/i.test(head)) return null;
  const r = head.match(/\b(\d+)\s+rounds?\b/i);
  if (r) return Number(r[1]);
  const scheme = head.match(/^\s*(\d+(?:\s*-\s*\d+)+)\b/);
  return scheme ? scheme[1]!.split('-').length : null;
}

/** Reps for each round of a rep scheme ("21-15-9 reps" = [21, 15, 9]), else null. */
export function schemeIn(head: string | undefined): number[] | null {
  const scheme = head?.match(/^\s*(\d+(?:\s*-\s*\d+)+)\s*reps?\b/i);
  return scheme ? scheme[1]!.split('-').map((x) => Number(x.trim())) : null;
}

const LEAD_SEC = 10;

/**
 * The workout in progress ("Let's go" on Today): a 10-second countdown with beeps, then a big clock (counts up, or down
 * for an AMRAP or EMOM) pinned on top, the movements to tap off as you go below it (a little confetti on each), rounds
 * counted for you, and when the last movement of the last round is ticked the clock stops and the top button becomes
 * Finish. The screen stays on (decision 0016).
 */
export default function Session() {
  const screenOn = useScreenOn();
  const t = logTarget();
  const router = useRouter();
  const { c } = useTheme();
  const { t: tx } = useI18n();
  const [base, setBase] = useState(0); // seconds counted before the last start
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [lead, setLead] = useState<number | null>(null); // the countdown before the clock starts
  const [, tick] = useState(0);
  const [done, setDone] = useState<Record<number, boolean>>({});
  const [rounds, setRounds] = useState(0);
  const [complete, setComplete] = useState(false);
  const [burst, setBurst] = useState({ n: 0, x: 0, y: 0, big: false });
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const rowY = useRef<Record<number, { y: number; h: number }>>({});
  const view = useRef({ y: 0, h: 0, w: 0 });
  const listY = useRef(0);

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
  // 10, 9, ... 3 (beep), 2 (beep), 1 (beep), Go (long beep) and the clock starts.
  useEffect(() => {
    if (lead === null) return;
    if (lead === 0) { beep('go'); setStartedAt(Date.now()); setLead(null); return; }
    if (lead <= 3) beep('tick');
    const id = setTimeout(() => setLead((n) => (n === null ? null : n - 1)), 1000);
    return () => clearTimeout(id);
  }, [lead]);

  if (!t) return <Screen><ErrorNote message={tx('Open a workout from Today first.')} /></Screen>;

  const [head, ...rest] = t.lines;
  const headIsTitle = !!head && /:$/.test(head.trim());
  const steps = headIsTitle ? rest : t.lines;
  const moves = steps.filter((l) => !/^time cap/i.test(l.trim()));
  const tabata = tabataSets(head, moves.length);
  if (tabata !== null) {
    // A Tabata gets its own interval clock; the score is logged once at the end, as for any workout.
    const done = () => { setLogTarget({ ...t, prefill: {} }); router.replace('/log'); };
    return <><Stack.Screen options={{ title: t.title }} /><TabataClock sets={tabata} movements={moves} demos={t.demos} screenOn={screenOn} onFinish={done} /></>;
  }
  const total = down === null ? roundsIn(head) : null;
  const scheme = schemeIn(head);
  const hasRounds = total === null && (t.log.scoreType === 'rounds-reps' || /\brounds?\b/i.test(head ?? ''));
  const cap = t.log.capMin;
  const nextIdx = steps.findIndex((_, k) => !done[k]);

  const startClock = () => {
    unlockSound();
    if (elapsed === 0) setLead(LEAD_SEC); else setStartedAt(Date.now());
  };
  const toggleClock = () => {
    if (lead !== null) { setLead(null); return; }
    if (running) { setBase(elapsed); setStartedAt(null); }
    else if (!over) startClock();
  };
  const finish = () => {
    const sec = Math.round(down !== null ? Math.min(elapsed, down) : elapsed);
    setLogTarget({ ...t, prefill: { timeSec: sec || undefined, rounds: rounds || undefined } });
    router.replace('/log');
  };
  const reset = () => { setBase(0); setDone({}); setRounds(0); setComplete(false); setLead(null); };

  // Keep the next movement in view without jumping the list around.
  const showRow = (i: number) => {
    const r = rowY.current[i];
    if (!r) return;
    const y = listY.current + r.y;
    const v = view.current;
    if (y < v.y + 8 || y + r.h > v.y + v.h - 8) scroll.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
  };

  const toggle = (i: number) => {
    const on = !done[i];
    const nextDone = { ...done, [i]: on };
    setDone(nextDone);
    if (!on) { setComplete(false); return; }
    const r = rowY.current[i];
    setBurst((b) => ({ n: b.n + 1, x: view.current.w / 2, y: r ? listY.current + r.y + r.h / 2 : 0, big: false }));
    const all = steps.every((_, k) => nextDone[k]);
    if (!all) { const n = steps.findIndex((_, k) => !nextDone[k]); setTimeout(() => showRow(n), 300); return; }
    const last = total === null ? down === null && !hasRounds : rounds + 1 >= total;
    if (last) {
      // The whole workout is done: stop the clock, celebrate, and the top button turns into Finish.
      if (running) { setBase(elapsed); setStartedAt(null); }
      if (total !== null) setRounds(total);
      setComplete(true);
      setBurst((b) => ({ n: b.n + 1, x: view.current.w / 2, y: 0, big: true }));
      setTimeout(() => scroll.current?.scrollTo({ y: 0, animated: true }), 200);
    } else {
      // End of a round: count it and clear the list for the next one.
      setTimeout(() => { setRounds((n) => n + 1); setDone({}); scroll.current?.scrollTo({ y: 0, animated: true }); }, 450);
    }
  };

  const shown = down !== null ? down - elapsed : elapsed;
  const topTitle = complete ? tx('Finish') : lead !== null ? tx('Cancel') : running ? tx('Pause') : over ? tx('Done') : elapsed ? tx('Resume') : tx('Start clock');

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ title: t.title }} />
      {/* Pinned: the clock and its button stay on top while the movements scroll below. */}
      <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10, gap: 10, borderBottomWidth: 1, borderBottomColor: c.line, backgroundColor: c.bg, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        <View style={{ alignItems: 'center', gap: 2 }}>
          {lead !== null ? (
            <>
              <Text accessibilityLiveRegion="assertive" style={{ fontFamily: fonts.bold, fontSize: 72, lineHeight: 84, color: c.accent, fontVariant: ['tabular-nums'] }}>{lead}</Text>
              <Small>{tx('Get ready')}</Small>
            </>
          ) : (
            <>
              <Text accessibilityRole="timer" accessibilityLabel={`${down !== null ? tx('Time left') : tx('Time')} ${clock(shown)}`}
                style={{ fontFamily: fonts.bold, fontSize: 72, lineHeight: 84, color: over || complete ? c.accent : c.ink, fontVariant: ['tabular-nums'] }}>{over ? tx('Time!') : clock(shown)}</Text>
              <Small>
                {total !== null ? `${tx('Round {n} of {total}', { n: Math.min(rounds + 1, total), total })}${scheme ? ` (${tx('{n} reps', { n: scheme[Math.min(rounds, total - 1)] ?? '' })})` : ''} · ` : ''}
                {down !== null ? tx('{n} min on the clock', { n: t.countdownMin! }) : cap ? tx('Time cap {cap}:00', { cap }) : tx('Counts up')}
                {screenOn ? ` · ${tx('the screen stays on')}` : ''}
              </Small>
            </>
          )}
        </View>
        {!screenOn ? <Small style={{ textAlign: 'center', color: c.accentSoftInk }}>{tx('Your phone may dim. Set Auto-Lock to Never while you train.')}</Small> : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button style={{ flex: 2 }} kind={running ? 'quiet' : 'primary'} title={topTitle} disabled={over && !complete} onPress={complete ? finish : toggleClock} />
          {!running && lead === null && elapsed > 0 ? <Button style={{ flex: 1 }} kind="quiet" title={tx('Reset')} onPress={reset} /> : null}
        </View>
      </View>

      <ScrollView ref={scroll} style={{ flex: 1 }} scrollEventThrottle={100}
        onLayout={(e) => { view.current.h = e.nativeEvent.layout.height; view.current.w = e.nativeEvent.layout.width; }}
        onScroll={(e) => { view.current.y = e.nativeEvent.contentOffset.y; }}
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        {headIsTitle ? <Text style={{ fontFamily: fonts.display, fontSize: 20, color: c.ink }}>{head}</Text> : null}
        <Small>{complete ? tx('All done! Tap Finish to log it.') : tx('Tap a movement when you finish it.')}</Small>
        <View style={{ gap: 8 }} onLayout={(e) => { listY.current = e.nativeEvent.layout.y; }}>
          {steps.map((l, i) => {
            const on = !!done[i];
            const next = !on && nextIdx === i;
            return (
              <Pressable key={i} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggle(i)}
                onLayout={(e) => { rowY.current[i] = { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height }; }}
                style={{ minHeight: 56, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10, opacity: on ? 0.6 : 1,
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
              <Small>{tx('Counted when you tick the last movement. Fix it here if needed.')}</Small>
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
        <Confetti burst={burst.n} x={burst.x} y={burst.y} big={burst.big} />
      </ScrollView>
    </View>
  );
}

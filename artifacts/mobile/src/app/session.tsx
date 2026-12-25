import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import type { AppDemo } from '@workspace/api-zod';
import { useScreenOn } from '@/lib/keep-awake';
import { useClockStyle } from '@/lib/clock-style';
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

/** The demo clip for a line of the workout ("15 Sit-up" → the Sit-up clip), matched on the movement's name. */
export function demoFor(line: string | undefined, demos: AppDemo[] | undefined): AppDemo | null {
  if (!line || !demos?.length) return null;
  const l = line.toLowerCase();
  const hits = demos.filter((d) => l.includes(d.name.toLowerCase()));
  return hits.sort((a, b) => b.name.length - a.name.length)[0] ?? null;
}

/**
 * The round times written into the log's Notes: each round's split and, in brackets, the clock when it ended.
 * `ends` are the clock's seconds at the end of each round; a rep scheme names rounds by their reps ("21 · 1:52 (1:52)").
 */
export function splitNotes(ends: number[], heading: string, scheme: number[] | null): string {
  if (ends.length < 2) return '';
  const rows = ends.map((e, i) => `${scheme?.[i] ?? i + 1} · ${clock(e - (ends[i - 1] ?? 0))} (${clock(e)})`);
  return `${heading}\n${rows.join('\n')}`;
}

const LEAD_SEC = 10;
const HOLD_MS = 1000;

/**
 * The workout in progress ("Let's go" on Today), decision 0058. Before the start: the whole workout and the demos, and
 * Start clock. Then a 10-second countdown with beeps, and a big clock with the round in an orange badge; the middle of
 * the screen is one big button for the movement you're on (tap it when done), the next one under it, and Now / Next
 * demo cards that open the clip full screen with the clock still running on top. Confetti on each tick, a bigger burst
 * and a "Round 3 done!" card at the end of a round. Pause is a small corner button you hold for a second, so a bump
 * can't stop the clock. When the last movement of the last round is ticked the clock stops; the round times go into
 * the log's Notes. The screen stays on (decision 0016).
 */
export default function Session() {
  const screenOn = useScreenOn();
  const [clockStyle] = useClockStyle(); // "simple" = no videos on the clock (Profile › Display)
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
  const [ends, setEnds] = useState<number[]>([]); // the clock at the end of each round
  const [complete, setComplete] = useState(false);
  const [flash, setFlash] = useState<{ round: number; split: number } | null>(null);
  const [burst, setBurst] = useState({ n: 0, big: false });
  const [video, setVideo] = useState<{ demo: AppDemo; now: boolean } | null>(null);
  const [holdHint, setHoldHint] = useState(false);
  const box = useRef({ w: 0, h: 0 });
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
  useEffect(() => { if (running && over && down !== null) { setBase(down); setStartedAt(null); setVideo(null); } }, [running, over, down]);
  // 10, 9, ... 3 (beep), 2 (beep), 1 (beep), Go (long beep) and the clock starts.
  useEffect(() => {
    if (lead === null) return;
    if (lead === 0) { beep('go'); setStartedAt(Date.now()); setLead(null); return; }
    if (lead <= 3) beep('tick');
    const id = setTimeout(() => setLead((n) => (n === null ? null : n - 1)), 1000);
    return () => clearTimeout(id);
  }, [lead]);
  useEffect(() => { if (!flash) return; const id = setTimeout(() => setFlash(null), 1300); return () => clearTimeout(id); }, [flash]);
  useEffect(() => { if (!holdHint) return; const id = setTimeout(() => setHoldHint(false), 2000); return () => clearTimeout(id); }, [holdHint]);

  if (!t) return <Screen><ErrorNote message={tx('Open a workout from Today first.')} /></Screen>;

  const [head, ...rest] = t.lines;
  const headIsTitle = !!head && /:$/.test(head.trim());
  const steps = headIsTitle ? rest : t.lines;
  const moves = steps.filter((l) => !/^time cap/i.test(l.trim()));
  const tabata = tabataSets(head, moves.length);
  if (tabata !== null) {
    // A Tabata gets its own interval clock; the score is logged once at the end, as for any workout.
    const finishTabata = () => { setLogTarget({ ...t, prefill: {} }); router.replace('/log'); };
    return <><Stack.Screen options={{ title: t.title }} /><TabataClock sets={tabata} movements={moves} demos={clockStyle === 'simple' ? undefined : t.demos} screenOn={screenOn} onFinish={finishTabata} /></>;
  }
  const total = down === null ? roundsIn(head) : null;
  const scheme = schemeIn(head);
  const hasRounds = total === null && (t.log.scoreType === 'rounds-reps' || /\brounds?\b/i.test(head ?? ''));
  const cap = t.log.capMin;
  const cur = moves.findIndex((_, k) => !done[k]);
  const lastRound = total !== null ? rounds + 1 >= total : down === null && !hasRounds;
  const before = !running && lead === null && elapsed === 0 && !complete;
  const paused = !running && lead === null && elapsed > 0 && !complete && !over;
  const ended = complete || over;
  const reps = scheme ? scheme[Math.min(rounds, scheme.length - 1)] : undefined;

  // What comes after the movement you're on: the next one in this round, or the first of the next round.
  const after = cur < 0 ? -1 : moves.findIndex((_, k) => k > cur && !done[k]);
  const nextLine = cur < 0 ? null : after >= 0 ? moves[after]! : lastRound ? null : moves[0]!;
  const nextReps = scheme && after < 0 ? scheme[Math.min(rounds + 1, scheme.length - 1)] : reps;
  const nextLabel = nextLine === null ? tx('Last one!')
    : `${nextReps !== undefined ? `${nextReps} ` : ''}${nextLine}${after < 0 && hasRounds ? ` (${tx('round {n}', { n: rounds + 2 })})` : ''}`;

  const badge = total !== null
    ? (scheme ? tx('Round of {n}', { n: reps ?? '' }) : tx('Round {n} of {total}', { n: Math.min(rounds + 1, total), total }))
    : hasRounds ? tx('Round {n}', { n: rounds + 1 }) : null;
  const lastSplit = ends.length ? ends[ends.length - 1]! - (ends[ends.length - 2] ?? 0) : null;
  const paceLine = lastSplit === null ? null
    : scheme ? tx('{n} took {time}', { n: scheme[ends.length - 1] ?? '', time: clock(lastSplit) })
    : hasRounds ? tx('{n} rounds done · last one {time}', { n: rounds, time: clock(lastSplit) })
    : tx('Last round {time}', { time: clock(lastSplit) });

  const startClock = () => { unlockSound(); if (elapsed === 0) setLead(LEAD_SEC); else setStartedAt(Date.now()); };
  const pause = () => { if (running) { setBase(elapsed); setStartedAt(null); } };
  const finish = () => {
    const sec = Math.round(down !== null ? Math.min(elapsed, down) : elapsed);
    const notes = splitNotes(ends, tx('Round times:'), scheme);
    setLogTarget({ ...t, prefill: { timeSec: sec || undefined, rounds: rounds || undefined, notes: notes || undefined } });
    router.replace('/log');
  };
  const reset = () => { setBase(0); setStartedAt(null); setDone({}); setRounds(0); setEnds([]); setComplete(false); setLead(null); setFlash(null); };

  // Tap the big button: that movement is done.
  const tickOff = () => {
    if (cur < 0 || flash || ended) return;
    const nextDone = { ...done, [cur]: true };
    const all = moves.every((_, k) => nextDone[k]);
    if (!all) { setDone(nextDone); setBurst((b) => ({ n: b.n + 1, big: false })); return; }
    const now = Math.round(elapsed);
    const split = now - (ends[ends.length - 1] ?? 0);
    setEnds((e) => [...e, now]);
    setBurst((b) => ({ n: b.n + 1, big: true }));
    if (lastRound) {
      // The whole workout is done: stop the clock and celebrate; the button turns into Finish and log.
      setDone(nextDone);
      if (running) { setBase(elapsed); setStartedAt(null); }
      if (total !== null) setRounds(total);
      setComplete(true);
    } else {
      // End of a round: count it, show "Round 3 done!" for a moment and start the next one.
      setFlash({ round: rounds + 1, split });
      setRounds((n) => n + 1);
      setDone({});
    }
  };
  // Undo the last tap in this round (a mis-tap).
  const lastDone = Math.max(-1, ...Object.keys(done).filter((k) => done[Number(k)]).map(Number));
  const undo = () => { if (lastDone >= 0 && !complete) setDone((d) => ({ ...d, [lastDone]: false })); };

  const demos = clockStyle === 'simple' ? undefined : t.demos;
  const nowDemo = demoFor(moves[cur], demos);
  const nextDemo = nextLine ? demoFor(nextLine, demos) : null;
  const timeText = over ? tx('Time!') : clock(down !== null ? down - elapsed : elapsed);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ title: t.title }} />
      {before ? (
        // Before the start: the whole workout as a reminder.
        <>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 24, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
            {headIsTitle ? <Text style={{ fontFamily: fonts.display, fontSize: 26, lineHeight: 34, color: c.ink }}>{head}</Text> : null}
            {steps.map((l, i) => (
              <View key={i} style={{ backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12 }}>
                <Text style={{ fontFamily: fonts.medium, fontSize: 18, lineHeight: 24, color: c.ink }}>{l}</Text>
              </View>
            ))}
            {down !== null ? <Small>{tx('{n} min on the clock', { n: t.countdownMin! })}</Small> : cap ? <Small>{tx('Time cap {cap}:00', { cap })}</Small> : null}
            <DemoStrip demos={demos} />
          </ScrollView>
          <View style={{ padding: 16, paddingBottom: 24, gap: 8, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
            <Button title={tx('Start clock')} onPress={startClock} style={{ minHeight: 60, borderRadius: 30 }} />
            <Small style={{ textAlign: 'center' }}>{screenOn ? `${tx('10 s to get ready')} · ${tx('the screen stays on')}` : tx('Your phone may dim. Set Auto-Lock to Never while you train.')}</Small>
          </View>
        </>
      ) : (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
          {/* The clock, the round and the pace. */}
          <View style={{ alignItems: 'center', gap: 8 }}>
            {lead !== null ? (
              <>
                <Text accessibilityLiveRegion="assertive" style={{ fontFamily: fonts.bold, fontSize: 84, lineHeight: 96, color: c.accent, fontVariant: ['tabular-nums'] }}>{lead}</Text>
                <Text style={{ fontFamily: fonts.bold, fontSize: 22, color: c.ink }}>{tx('Get ready')}</Text>
              </>
            ) : (
              <>
                <Text accessibilityRole="timer" accessibilityLabel={`${down !== null ? tx('Time left') : tx('Time')} ${timeText}`}
                  style={{ fontFamily: fonts.bold, fontSize: 84, lineHeight: 96, color: paused ? c.mute : ended ? c.accent : c.ink, fontVariant: ['tabular-nums'] }}>{timeText}</Text>
                {badge && !complete ? (
                  <Text accessibilityLiveRegion="polite" style={{ fontFamily: fonts.bold, fontSize: 24, color: paused ? c.mute : c.accentInk, backgroundColor: paused ? c.sand : c.accent, paddingHorizontal: 20, paddingVertical: 7, borderRadius: 999, overflow: 'hidden' }}>
                    {paused ? `${tx('Paused')} · ${badge}` : badge}
                  </Text>
                ) : null}
                {scheme && total !== null && !complete ? (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {scheme.map((r, i) => (
                      <Text key={i} style={{ fontFamily: fonts.bold, fontSize: 18, paddingHorizontal: 14, paddingVertical: 3, borderRadius: 999, overflow: 'hidden',
                        backgroundColor: i < rounds ? c.teal : i === rounds ? c.accent : c.sand, color: i < rounds ? c.bg : i === rounds ? c.accentInk : c.mute }}>{r}</Text>
                    ))}
                  </View>
                ) : null}
                {paceLine ? <Text style={{ fontFamily: fonts.medium, fontSize: 16, color: c.teal }}>{paceLine}</Text> : null}
                {down !== null && !over ? <Small>{tx('left of {time}', { time: clock(down) })}</Small> : cap && !ended ? <Small>{tx('Time cap {cap}:00', { cap })}</Small> : null}
              </>
            )}
            {running ? <HoldToPause onPause={pause} onTap={() => setHoldHint(true)} label={tx('Hold')} a11y={tx('Pause (press and hold)')} /> : null}
          </View>
          {holdHint ? <Small style={{ textAlign: 'center', color: c.accentSoftInk }}>{tx('Press and hold the pause button for a second to pause.')}</Small> : null}
          {!screenOn ? <Small style={{ textAlign: 'center', color: c.accentSoftInk }}>{tx('Your phone may dim. Set Auto-Lock to Never while you train.')}</Small> : null}

          {lead !== null ? (
            <>
              <Text style={{ textAlign: 'center', fontFamily: fonts.medium, fontSize: 20, color: c.mute }}>{tx('First up')}: {moves[0]}</Text>
              <Button kind="quiet" title={tx('Cancel')} onPress={() => setLead(null)} />
            </>
          ) : paused ? (
            <View style={{ gap: 12, marginTop: 24 }}>
              <Button title={tx('Resume')} onPress={startClock} style={{ minHeight: 62, borderRadius: 31 }} />
              <Button kind="quiet" title={tx('Start over')} onPress={reset} style={{ borderRadius: 26 }} />
              <Button kind="quiet" title={tx('Finish and log')} onPress={finish} style={{ borderRadius: 26 }} />
            </View>
          ) : (
            <>
              {/* The big button: the movement you're on. */}
              <View style={{ zIndex: 10 }} onLayout={(e) => { box.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }; }}>
                {ended ? (
                  <View style={{ minHeight: 200, borderRadius: 28, backgroundColor: c.tealSoft, borderWidth: 3, borderColor: c.teal, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 18 }}>
                    <Text style={{ fontSize: 44, color: c.teal }}>✓</Text>
                    <Text style={{ fontFamily: fonts.bold, fontSize: 30, color: c.tealInk, textAlign: 'center' }}>{over ? tx('Time!') : tx('All done!')}</Text>
                    <Text style={{ fontFamily: fonts.medium, fontSize: 18, color: c.teal, textAlign: 'center' }}>{tx('Tap Finish to log it.')}</Text>
                  </View>
                ) : flash ? (
                  <View accessibilityLiveRegion="assertive" style={{ minHeight: 200, borderRadius: 28, backgroundColor: c.tealSoft, borderWidth: 3, borderColor: c.teal, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 18 }}>
                    <Text style={{ fontSize: 44, color: c.teal }}>✓</Text>
                    <Text style={{ fontFamily: fonts.bold, fontSize: 30, color: c.tealInk, textAlign: 'center' }}>{scheme ? tx('Round of {n} done!', { n: scheme[flash.round - 1] ?? '' }) : tx('Round {n} done!', { n: flash.round })}</Text>
                    <Text style={{ fontFamily: fonts.medium, fontSize: 20, color: c.teal }}>{clock(flash.split)}</Text>
                  </View>
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel={`${moves[cur] ?? ''}. ${tx('Tap when done')}`} onPress={tickOff}
                    style={({ pressed }) => ({ minHeight: 200, borderRadius: 28, backgroundColor: pressed ? c.accentSoft : c.card, borderWidth: 3, borderColor: c.accent, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 20 })}>
                    {reps !== undefined ? <Text style={{ fontFamily: fonts.bold, fontSize: 22, color: c.accent }}>{tx('{n} reps', { n: reps })}</Text> : null}
                    <Text style={{ fontFamily: fonts.bold, fontSize: 34, lineHeight: 40, color: c.ink, textAlign: 'center' }}>{moves[cur]}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: c.mute }} />
                      <Text style={{ fontFamily: fonts.body, fontSize: 16, color: c.mute }}>{tx('Tap when done')}</Text>
                    </View>
                  </Pressable>
                )}
                <Confetti burst={burst.n} x={box.current.w / 2} y={box.current.h / 2} big={burst.big} />
              </View>

              {!ended ? (
                <View style={{ alignItems: 'center', gap: 2 }}>
                  <Text style={{ fontFamily: fonts.medium, fontSize: 13, letterSpacing: 1, color: c.mute }}>{tx('NEXT')}</Text>
                  <Text style={{ fontFamily: fonts.medium, fontSize: 21, lineHeight: 27, color: c.mute, textAlign: 'center' }}>{nextLabel}</Text>
                  {lastDone >= 0 && !flash ? (
                    <Pressable accessibilityRole="button" onPress={undo} hitSlop={10} style={{ paddingVertical: 6, paddingHorizontal: 12 }}>
                      <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: c.teal, textDecorationLine: 'underline' }}>{tx('Undo last tap')}</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              {!ended && (nowDemo || nextDemo) ? (
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <DemoCard demo={flash ? null : nowDemo} tag={tx('Now')} onOpen={(d) => setVideo({ demo: d, now: true })} />
                  <DemoCard demo={nextDemo} tag={tx('Next')} dim onOpen={(d) => setVideo({ demo: d, now: false })} />
                </View>
              ) : null}

              <View style={{ flexGrow: 1 }} />
              {ended
                ? <Button title={tx('Finish and log')} onPress={finish} style={{ minHeight: 60, borderRadius: 30 }} />
                : <Button kind="quiet" title={tx('Finish early and log')} onPress={finish} style={{ borderRadius: 26 }} />}
              {ended ? <Button kind="quiet" title={tx('Start over')} onPress={reset} style={{ borderRadius: 26 }} /> : null}
            </>
          )}
        </ScrollView>
      )}

      {video ? (
        <ClockVideo demo={video.demo} time={timeText} badge={badge} running={running}
          onDone={video.now ? () => { setVideo(null); tickOff(); } : undefined} onClose={() => setVideo(null)} />
      ) : null}
    </View>
  );
}

/** The small pause button in the clock's corner: a tap only shows a hint; holding it for a second (the ring fills) pauses. */
function HoldToPause({ onPause, onTap, label, a11y }: { onPause: () => void; onTap: () => void; label: string; a11y: string }) {
  const { c } = useTheme();
  const fill = useRef(new Animated.Value(0)).current;
  const grow = () => Animated.timing(fill, { toValue: 1, duration: HOLD_MS, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' }).start();
  const stop = () => { fill.stopAnimation(); fill.setValue(0); };
  return (
    <View style={{ position: 'absolute', right: 0, top: 10, alignItems: 'center', gap: 3 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={a11y} delayLongPress={HOLD_MS} onLongPress={() => { stop(); onPause(); }} onPress={onTap}
        onPressIn={grow} onPressOut={stop} hitSlop={6}
        style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: c.line, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <Animated.View pointerEvents="none" style={{ position: 'absolute', width: 44, height: 44, borderRadius: 22, backgroundColor: c.accent, opacity: 0.85, transform: [{ scale: fill }] }} />
        <View style={{ flexDirection: 'row', gap: 4 }}>
          <View style={{ width: 4, height: 14, borderRadius: 1, backgroundColor: c.mute }} />
          <View style={{ width: 4, height: 14, borderRadius: 1, backgroundColor: c.mute }} />
        </View>
      </Pressable>
      <Text style={{ fontFamily: fonts.body, fontSize: 11, color: c.mute }}>{label}</Text>
    </View>
  );
}

/** A Now / Next demo card under the big button; empty space when that movement has no clip. */
function DemoCard({ demo, tag, dim, onOpen }: { demo: AppDemo | null; tag: string; dim?: boolean; onOpen: (d: AppDemo) => void }) {
  const { c } = useTheme();
  const { t } = useI18n();
  if (!demo) return <View style={{ flex: 1 }} />;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('Watch Olga demo {name}', { name: demo.name })} onPress={() => onOpen(demo)} style={{ flex: 1, gap: 6, opacity: dim ? 0.8 : 1 }}>
      <View style={{ height: 116, borderRadius: 16, overflow: 'hidden', backgroundColor: c.sand }}>
        <Image source={{ uri: demo.poster }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
        <Text style={{ position: 'absolute', left: 8, top: 8, backgroundColor: 'rgba(255,255,255,0.92)', color: '#1A1A1A', fontFamily: fonts.bold, fontSize: 12, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 10, overflow: 'hidden' }}>{tag}</Text>
        <View style={{ position: 'absolute', right: 8, bottom: 8, width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontSize: 14, marginLeft: 2 }}>▶</Text>
        </View>
      </View>
      <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 15, color: c.ink }}>{demo.name}</Text>
    </Pressable>
  );
}

/** A demo clip full screen during the workout: the clock and round stay on top and keep running. */
function ClockVideo({ demo, time, badge, running, onDone, onClose }: { demo: AppDemo; time: string; badge: string | null; running: boolean; onDone?: () => void; onClose: () => void }) {
  const { t } = useI18n();
  const player = useVideoPlayer(demo.video, (p) => { p.loop = true; p.muted = true; });
  useEffect(() => {
    const sub = player.addListener('statusChange', ({ status }) => { if (status === 'readyToPlay') player.play(); });
    player.play();
    return () => sub.remove();
  }, [player]);
  const bar = 'rgba(12,10,20,0.8)';
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} presentationStyle="fullScreen">
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls={false} />
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, paddingTop: 44, paddingHorizontal: 16, paddingBottom: 14, backgroundColor: bar, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 6, alignItems: 'flex-start' }}>
            <Text accessibilityRole="timer" style={{ color: running ? '#fff' : '#B8B0A4', fontFamily: fonts.bold, fontSize: 44, lineHeight: 50, fontVariant: ['tabular-nums'] }}>{time}</Text>
            {badge ? <Text style={{ backgroundColor: '#FF6A2B', color: '#1A1A1A', fontFamily: fonts.bold, fontSize: 16, paddingHorizontal: 12, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' }}>{badge}</Text> : null}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Close video')} onPress={onClose} hitSlop={8}
            style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontSize: 24, lineHeight: 26 }}>✕</Text>
          </Pressable>
        </View>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: 32, backgroundColor: bar, gap: 10 }}>
          <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 22, textAlign: 'center' }}>{demo.name}</Text>
          {onDone ? (
            <Pressable accessibilityRole="button" onPress={onDone} style={{ minHeight: 58, borderRadius: 29, backgroundColor: '#FF6A2B', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#1A1A1A', fontFamily: fonts.bold, fontSize: 18 }}>{t('Done with this one')}</Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" onPress={onClose} style={{ minHeight: 50, borderRadius: 25, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontFamily: fonts.medium, fontSize: 17 }}>{t('Back to the workout')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

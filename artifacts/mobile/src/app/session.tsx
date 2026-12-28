import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Image, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import type { AppDemo, LiftSet } from '@workspace/api-zod';
import { useScreenOn } from '@/lib/keep-awake';
import { useClockStyle } from '@/lib/clock-style';
import { track } from '@/lib/activity';
import { logTarget, setLogTarget } from '@/lib/log-target';
import { fonts, useTheme } from '@/lib/theme';
import { Button, ErrorNote, Screen, Small } from '@/components/ui';
import { Confetti } from '@/components/confetti';
import { beep, unlockSound } from '@/lib/beep';
import { useI18n } from '@/lib/i18n';
import { LiftClock } from '@/components/lift-clock';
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

/**
 * The workout in progress ("Let's go" on Today), decisions 0058 and 0061. One layout from the first second: the clock on
 * top (0:00, or the time an AMRAP counts down from) with the round in an orange badge, and one big button in the middle.
 * Before the start that button is Start clock; it counts 10 seconds down with beeps, then becomes the movement you're on
 * (tap it when done), with the next one under it. Below: a card that opens the current movement's clip, or, on the simple
 * timer, the whole workout. Confetti on each tick, a bigger burst and "Round 3 done!" at the end of a round. There is no
 * pause. When the last movement of the last round is ticked the clock stops; the round times go into the log's Notes.
 * The screen stays on (decision 0016).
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
  const [video, setVideo] = useState<AppDemo | null>(null);
  const box = useRef({ w: 0, h: 0 });
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  // Opened, started, each round, finished or left (decision 0074).
  const workout = t?.workoutId ?? '';
  const did = useRef({ started: false, finished: false, rounds: 0 });
  const started = () => { if (!did.current.started) { did.current.started = true; track('clock_start', { workout }); } };
  const finished = (early: boolean) => { did.current.finished = true; track('clock_finish', { workout, early, rounds: did.current.rounds }); };
  const kind = t?.log.lift ? 'lifting' : t && tabataSets(t.lines[0], 1) !== null ? 'tabata' : 'clock';
  useEffect(() => {
    if (!workout) return;
    track('workout_open', { workout, day: t?.date, indoor: !!t?.indoor, kind });
    const d = did.current;
    return () => { if (d.started && !d.finished) track('clock_left', { workout, rounds: d.rounds }); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
    if (lead === 0) { beep('go'); started(); setStartedAt(Date.now()); setLead(null); return; }
    if (lead <= 3) beep('tick');
    const id = setTimeout(() => setLead((n) => (n === null ? null : n - 1)), 1000);
    return () => clearTimeout(id);
  }, [lead]);
  useEffect(() => { if (!flash) return; const id = setTimeout(() => setFlash(null), 1300); return () => clearTimeout(id); }, [flash]);

  if (!t) return <Screen><ErrorNote message={tx('Open a workout from Today first.')} /></Screen>;

  if (t.log.lift) {
    // A heavy day has no clock to beat: sets and rests instead.
    const finishLift = (r: { loads: number[]; sets: LiftSet[] }) => { finished(false); setLogTarget({ ...t, prefill: r }); router.replace('/log'); };
    return <><Stack.Screen options={{ title: t.title || (t.lines[0] ?? '').replace(/:$/, '') }} /><LiftClock t={t} plan={t.log.lift} screenOn={screenOn} onStart={started} onFinish={finishLift} /></>;
  }
  const [head, ...rest] = t.lines;
  const headIsTitle = !!head && /:$/.test(head.trim());
  const steps = headIsTitle ? rest : t.lines;
  const moves = steps.filter((l) => !/^time cap/i.test(l.trim()));
  const tabata = tabataSets(head, moves.length);
  if (tabata !== null) {
    // A Tabata gets its own interval clock; the score is logged once at the end, as for any workout.
    const finishTabata = () => { finished(false); setLogTarget({ ...t, prefill: {} }); router.replace('/log'); };
    return <><Stack.Screen options={{ title: t.title }} /><TabataClock sets={tabata} movements={moves} demos={clockStyle === 'simple' ? undefined : t.demos} screenOn={screenOn} onStart={started} onFinish={finishTabata} /></>;
  }
  const total = down === null ? roundsIn(head) : null;
  const scheme = schemeIn(head);
  const hasRounds = total === null && (t.log.scoreType === 'rounds-reps' || /\brounds?\b/i.test(head ?? ''));
  const cap = t.log.capMin;
  const cur = moves.findIndex((_, k) => !done[k]);
  const lastRound = total !== null ? rounds + 1 >= total : down === null && !hasRounds;
  const ready = !running && lead === null && elapsed === 0 && !complete;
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

  const startClock = () => { unlockSound(); setLead(LEAD_SEC); };
  // A double tap on Start clock must not cancel the countdown it just started.
  const cancelStart = () => { if (lead !== null && lead < LEAD_SEC) setLead(null); };
  const finish = () => {
    finished(!ended);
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
    did.current.rounds = rounds + 1;
    track('clock_round', { workout, round: rounds + 1 });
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
  // The whole workout under NEXT: always on the simple timer, and when there is no clip for any of its movements.
  const showList = !moves.some((m) => demoFor(m, demos));
  const starting = ready || lead !== null;
  const timeText = over ? tx('Time!') : clock(down !== null ? down - elapsed : elapsed);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ title: t.title }} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        {/* The clock, the round and the pace. */}
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Text accessibilityRole="timer" accessibilityLabel={`${down !== null ? tx('Time left') : tx('Time')} ${timeText}`}
            style={{ fontFamily: fonts.bold, fontSize: 84, lineHeight: 96, color: ended ? c.accent : c.ink, fontVariant: ['tabular-nums'] }}>{timeText}</Text>
          {badge && !complete ? (
            <Text accessibilityLiveRegion="polite" style={{ fontFamily: fonts.bold, fontSize: 24, color: c.accentInk, backgroundColor: c.accent, paddingHorizontal: 20, paddingVertical: 7, borderRadius: 999, overflow: 'hidden' }}>
              {badge}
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
          {down !== null && starting ? <Small>{tx('{n} min, counts down', { n: t.countdownMin! })}</Small> : down !== null && !over ? <Small>{tx('left of {time}', { time: clock(down) })}</Small> : cap && !ended ? <Small>{tx('Time cap {cap}:00', { cap })}</Small> : null}
        </View>
        {!screenOn ? <Small style={{ textAlign: 'center', color: c.accentSoftInk }}>{tx('Your phone may dim. Set Auto-Lock to Never while you train.')}</Small> : null}

        {/* The big button: the movement you're on. */}
        <View style={{ zIndex: 10 }} onLayout={(e) => { box.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }; }}>
          {starting ? (
            // Start clock, then the 10-second countdown, in the place of the movement button.
            <Pressable accessibilityRole="button" accessibilityLabel={ready ? `${tx('Start clock')}. ${tx('10 seconds to get ready')}` : tx('Tap to cancel')} onPress={ready ? startClock : cancelStart}
              style={({ pressed }) => ({ minHeight: 200, borderRadius: 28, backgroundColor: c.accent, opacity: pressed ? 0.85 : 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 18 })}>
              {ready ? (
                <>
                  <Text style={{ fontFamily: fonts.bold, fontSize: 40, lineHeight: 48, color: c.accentInk, textAlign: 'center' }}>{tx('Start clock')}</Text>
                  <Text style={{ fontFamily: fonts.medium, fontSize: 17, color: c.accentInk, textAlign: 'center' }}>{tx('10 seconds to get ready')}</Text>
                </>
              ) : (
                <>
                  <Text style={{ fontFamily: fonts.bold, fontSize: 22, color: c.accentInk }}>{tx('Get ready')}</Text>
                  <Text accessibilityLiveRegion="assertive" style={{ fontFamily: fonts.bold, fontSize: 84, lineHeight: 92, color: c.accentInk, fontVariant: ['tabular-nums'] }}>{lead}</Text>
                  <Text style={{ fontFamily: fonts.medium, fontSize: 16, color: c.accentInk }}>{tx('Tap to cancel')}</Text>
                </>
              )}
            </Pressable>
          ) : ended ? (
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
              <Text style={{ fontFamily: fonts.body, fontSize: 17, color: c.mute }}>{tx('Tap when done')}</Text>
            </Pressable>
          )}
          <Confetti burst={burst.n} x={box.current.w / 2} y={box.current.h / 2} big={burst.big} />
        </View>

        {!ended ? (
          <View style={{ alignItems: 'center', gap: 2 }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 17, letterSpacing: 1.5, color: c.mute }}>{starting ? tx('FIRST UP') : tx('NEXT')}</Text>
            <Text style={{ fontFamily: fonts.medium, fontSize: 22, lineHeight: 28, color: c.mute, textAlign: 'center' }}>{starting ? `${reps !== undefined ? `${reps} ` : ''}${moves[0] ?? ''}` : nextLabel}</Text>
            {lastDone >= 0 && !flash ? (
              <Pressable accessibilityRole="button" onPress={undo} hitSlop={10} style={{ paddingVertical: 6, paddingHorizontal: 12 }}>
                <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: c.teal, textDecorationLine: 'underline' }}>{tx('Undo last tap')}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {ended ? <View style={{ flexGrow: 1 }} />
          : showList ? <WorkoutList head={headIsTitle ? head : undefined} lines={moves} current={starting || flash ? -1 : cur} />
          : <>{nowDemo && !flash ? <DemoCard demo={nowDemo} onOpen={setVideo} /> : null}<View style={{ flexGrow: 1 }} /></>}
        {ended
          ? <Button title={tx('Finish and log')} onPress={finish} style={{ minHeight: 60, borderRadius: 30 }} />
          : starting ? null : <Button kind="quiet" title={tx('Finish early and log')} onPress={finish} style={{ borderRadius: 26 }} />}
        {ended ? <Button kind="quiet" title={tx('Start over')} onPress={reset} style={{ borderRadius: 26 }} /> : null}
      </ScrollView>

      {video ? (
        <ClockVideo demo={video} time={lead !== null ? String(lead) : timeText} badge={badge} onClose={() => setVideo(null)} />
      ) : null}
    </View>
  );
}

/** The whole workout under NEXT, the movement you're on highlighted. It scrolls on its own when it doesn't fit. */
function WorkoutList({ head, lines, current }: { head?: string; lines: string[]; current: number }) {
  const { c } = useTheme();
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const tops = useRef<number[]>([]);
  // Keep the current movement in view.
  useEffect(() => { if (current >= 0) list.current?.scrollTo({ y: Math.max(0, (tops.current[current] ?? 0) - 44), animated: true }); }, [current]);
  return (
    <ScrollView ref={list} nestedScrollEnabled style={{ flexGrow: 1, flexShrink: 0, flexBasis: 150, borderTopWidth: 1, borderColor: c.line }} contentContainerStyle={{ paddingVertical: 10 }}>
      {head ? <Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 21, color: c.ink, paddingHorizontal: 14, marginBottom: 4 }}>{head}</Text> : null}
      {lines.map((l, i) => (
        <View key={i} onLayout={(e) => { tops.current[i] = e.nativeEvent.layout.y; }} style={{ borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: i === current ? c.accentSoft : 'transparent' }}>
          <Text style={{ fontFamily: i === current ? fonts.bold : fonts.body, fontSize: 17, lineHeight: 23, color: i === current ? c.ink : c.mute }}>{l}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

/** The current movement's demo, under NEXT. */
function DemoCard({ demo, onOpen }: { demo: AppDemo; onOpen: (d: AppDemo) => void }) {
  const { c } = useTheme();
  const { t } = useI18n();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('Watch Olga demo {name}', { name: demo.name })} onPress={() => onOpen(demo)}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 10, borderRadius: 18, borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.sand : c.card })}>
      <View style={{ width: 120, height: 120, borderRadius: 14, overflow: 'hidden', backgroundColor: c.sand }}>
        <Image source={{ uri: demo.poster }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
        <View style={{ position: 'absolute', right: 8, bottom: 8, width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontSize: 14, marginLeft: 2 }}>▶</Text>
        </View>
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 13, letterSpacing: 1, color: c.mute }}>{t('SEE HOW')}</Text>
        <Text style={{ fontFamily: fonts.bold, fontSize: 22, lineHeight: 27, color: c.ink }}>{demo.name}</Text>
        <Text style={{ fontFamily: fonts.body, fontSize: 15, color: c.mute }}>{t('Tap to watch Olga')}</Text>
      </View>
    </Pressable>
  );
}

/**
 * Watching a movement during the workout: the clock and round on top, still running, the clip looping in the middle and
 * one button back. `playsInline` keeps an iPhone from opening its own full-screen player over the clock.
 */
function ClockVideo({ demo, time, badge, onClose }: { demo: AppDemo; time: string; badge: string | null; onClose: () => void }) {
  const { t } = useI18n();
  useEffect(() => {
    const at = Date.now();
    track('demo_open', { movement: demo.name, from: 'clock' });
    return () => track('demo_close', { movement: demo.name }, Date.now() - at);
  }, [demo.name]);
  const player = useVideoPlayer(demo.video, (p) => { p.loop = true; p.muted = true; });
  useEffect(() => {
    const sub = player.addListener('statusChange', ({ status }) => { if (status === 'readyToPlay') player.play(); });
    player.play();
    return () => sub.remove();
  }, [player]);
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} presentationStyle="fullScreen">
      <View style={{ flex: 1, backgroundColor: '#0E0C16', paddingTop: 44, paddingHorizontal: 16, paddingBottom: 30, gap: 16 }}>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Text accessibilityRole="timer" style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 64, lineHeight: 70, fontVariant: ['tabular-nums'] }}>{time}</Text>
          {badge ? <Text style={{ backgroundColor: '#FF6A2B', color: '#1A1A1A', fontFamily: fonts.bold, fontSize: 20, paddingHorizontal: 16, paddingVertical: 5, borderRadius: 999, overflow: 'hidden' }}>{badge}</Text> : null}
        </View>
        {/* Low Power Mode on an iPhone can hold the clip back; a tap starts it. */}
        <Pressable accessibilityLabel={demo.name} onPress={() => player.play()} style={{ flex: 1, minHeight: 0, borderRadius: 22, overflow: 'hidden', backgroundColor: '#000' }}>
          <VideoView player={player} style={{ width: '100%', height: '100%' }} contentFit="contain" nativeControls={false} playsInline />
        </Pressable>
        <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 26, lineHeight: 32, textAlign: 'center' }}>{demo.name}</Text>
        <Pressable accessibilityRole="button" onPress={onClose} style={{ minHeight: 60, borderRadius: 30, backgroundColor: '#FF6A2B', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#1A1A1A', fontFamily: fonts.bold, fontSize: 19 }}>{t('Back to the timer')}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

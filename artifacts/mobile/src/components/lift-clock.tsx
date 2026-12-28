import { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import type { AppLiftPlan, LiftSet } from '@workspace/api-zod';
import { fonts, useTheme } from '@/lib/theme';
import { Button, Small } from '@/components/ui';
import { Confetti } from '@/components/confetti';
import { beep, unlockSound } from '@/lib/beep';
import { useI18n } from '@/lib/i18n';
import { clockText, loadsOf, planIndex, setText } from '@/lib/lifting';
import { clearDraft, loadDraft, saveDraft, type LiftDraft, type TimedSet } from '@/lib/lift-draft';
import type { LogTarget } from '@/lib/log-target';

const LEAD_SEC = 10;

/** The recorded sets with the rest before each: the seconds since the set before it was tapped. */
const withRest = (sets: TimedSet[]): LiftSet[] => sets.map(({ at, ...s }, i) => (i ? { ...s, restSec: Math.max(0, Math.round((at - sets[i - 1]!.at) / 1000)) } : s));

/**
 * The timer for heavy days (decision 0062). Lifting is not timed, so there is no Start: the person taps Set done and the
 * clock shows the rest since, for as long as they like.
 *  - A max day: set after set to the day's heaviest.
 *  - Sets such as 5-5-5-5-5: warm-ups first, then "Make this heavy set 1 of 5"; a missed set is tried again.
 *  - A prescribed rest counts down between heavy sets and beeps.
 *  - A lift every minute or two: the clock runs by itself; a set nobody tapped counts as done with the weight shown.
 * Sets, weights and rests go to the log, where they can be changed. Everything is kept on the phone until it is saved.
 */
export function LiftClock({ t, plan, screenOn, onStart, onFinish }: { t: LogTarget; plan: AppLiftPlan; screenOn: boolean; onStart: () => void; onFinish: (r: { loads: number[]; sets: LiftSet[] }) => void }) {
  const { c } = useTheme();
  const { t: tx, tp } = useI18n();
  const kg = t.units === 'kg';
  const step = kg ? 2.5 : 5;
  const jumps = kg ? [5, 10, 15, 25] : [10, 20, 30, 50];
  const lastSets = t.last?.sets;
  const fresh = (): LiftDraft => ({
    sets: [], warm: plan.kind !== 'max', clockStart: null,
    load: String(lastSets?.[0]?.load ?? (plan.barbell ? (t.female ? (kg ? 15 : 35) : kg ? 20 : 45) : kg ? 10 : 20)),
    reps: lastSets?.[0]?.reps ?? (plan.kind === 'max' ? 10 : plan.sets[0]?.reps ?? 5),
  });
  const [d, setD] = useState<LiftDraft>(fresh);
  const [loaded, setLoaded] = useState(false);
  const [, tick] = useState(0);
  const [burst, setBurst] = useState({ n: 0, big: false });
  const [sure, setSure] = useState(false);
  const box = useRef({ w: 0, h: 0 });
  const beeped = useRef('');

  // Pick up a session left a little while ago (another app, a reload).
  useEffect(() => { let on = true; void loadDraft(t).then((x) => { if (!on) return; if (x) setD(x); setLoaded(true); }); return () => { on = false; }; }, [t]);
  useEffect(() => { if (loaded && (d.sets.length || d.clockStart !== null)) saveDraft(t, d); }, [d, loaded, t]);
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 200); return () => clearInterval(id); }, []);

  const now = Date.now();
  const { sets, warm, reps } = d;
  const load = Number(d.load.replace(',', '.')) || 0;
  const recorded = withRest(sets);
  const at = planIndex(plan, recorded); // the heavy set to do now
  const total = plan.sets.length;
  const cur = plan.sets[Math.min(at, total - 1)];
  const lifts = Math.max(1, new Set(plan.sets.map((s) => s.lift)).size);
  const heavy = plan.kind !== 'max' && !warm;
  const last = sets[sets.length - 1];
  const since = last ? (now - last.at) / 1000 : 0;

  // On the clock: set k runs from clockStart + k × every.
  const every = plan.everySec ?? 0;
  const onClock = plan.kind === 'clock' && d.clockStart !== null;
  const run = onClock ? (now - d.clockStart!) / 1000 : 0;
  const lead = onClock && run < 0 ? Math.ceil(-run) : null;
  const window = onClock && run >= 0 ? Math.floor(run / every) : 0;
  const doneThis = onClock && at > window; // this window's set is already tapped
  const complete = heavy && total > 0 && at >= total;
  const toNext = onClock && lead === null ? every - (run - window * every) : 0;

  // A prescribed rest runs after a heavy set, made or missed, while there is another one to do.
  const resting = plan.restSec !== null && heavy && !complete && !!last && !last.warmUp;
  const restLeft = resting ? plan.restSec! - since : 0;

  // Nobody has to touch the phone on the clock: a window that ends without a tap is a set done with the weight shown.
  useEffect(() => {
    if (!onClock || complete || window <= at) return;
    setD((x) => {
      const out = [...x.sets];
      for (let k = planIndex(plan, withRest(out)); k < Math.min(window, total); k++) out.push({ load, reps, at: x.clockStart! + k * every * 1000 + 1000 });
      return { ...x, sets: out };
    });
  }, [onClock, complete, window, at, plan, total, load, reps, every]);

  // Beeps: 3, 2, 1 and a long one when the next set starts (on the clock) or the rest is over.
  const count = lead !== null ? lead : onClock && !complete && window < total - 1 ? toNext : resting ? restLeft : null;
  const phase = lead !== null ? 'lead' : onClock ? `w${window}` : `r${sets.length}`;
  useEffect(() => {
    if (onClock && lead === null && !complete && beeped.current !== `go${window}`) {
      const first = beeped.current === '' && window > 0; // came back to a running clock: no late beep
      beeped.current = `go${window}`;
      if (!first && run - window * every < 1) beep('go');
    }
    if (count === null) return;
    const n = Math.ceil(count);
    if (n >= 1 && n <= 3 && beeped.current !== `${phase}:${n}`) { beeped.current = `${phase}:${n}`; beep('tick'); }
    if (resting && count <= 0 && beeped.current !== `${phase}:go`) { const late = count < -2; beeped.current = `${phase}:go`; if (!late) beep('go'); }
  });

  const setLoad = (v: number) => setD((x) => ({ ...x, load: String(Math.max(0, Math.round(v * 100) / 100)) }));
  const setReps = (n: number) => setD((x) => ({ ...x, reps: Math.max(1, Math.min(100, n)) }));

  const record = (missed: boolean) => {
    unlockSound(); setSure(false); Keyboard.dismiss();
    if (complete || doneThis) return;
    const set: TimedSet = { load, reps, at: Date.now(), ...(warm && plan.kind !== 'max' ? { warmUp: true } : {}), ...(missed ? { missed: true } : {}), ...(cur?.lift ? { lift: cur.lift } : {}) };
    const next = [...sets, set];
    const k = planIndex(plan, withRest(next));
    const nextSet = plan.sets[k];
    // The next heavy set's reps come from the scheme; another lift starts with its own warm-up.
    const newLift = heavy && !!nextSet && nextSet.lift !== cur?.lift;
    setD({ ...d, sets: next, reps: heavy && nextSet?.reps ? nextSet.reps : reps, warm: newLift ? true : warm });
    if (!missed) setBurst((b) => ({ n: b.n + 1, big: heavy && k >= total }));
  };
  const goHeavy = () => { unlockSound(); Keyboard.dismiss(); setD((x) => ({ ...x, warm: false, reps: cur?.reps ?? x.reps })); };
  const startClock = () => { onStart(); unlockSound(); Keyboard.dismiss(); beeped.current = 'start'; setD((x) => ({ ...x, warm: false, reps: cur?.reps ?? x.reps, clockStart: Date.now() + LEAD_SEC * 1000 })); };
  // Undo a mis-tap. On the clock only this window's set: the earlier ones are over.
  const canUndo = !!last && (!onClock || (doneThis && !complete) || (complete && window < total));
  const undo = () => setD((x) => {
    const gone = x.sets[x.sets.length - 1];
    return gone ? { ...x, sets: x.sets.slice(0, -1), load: String(gone.load), reps: gone.reps, warm: !!gone.warmUp } : x;
  });
  const backToWarmUp = heavy && !onClock && !complete && !sets.some((s) => !s.warmUp && (s.lift ?? 0) === (cur?.lift ?? 0));
  const startOver = () => { if (!sure) { setSure(true); return; } setSure(false); beeped.current = ''; clearDraft(t); setD(fresh()); };
  const finish = () => onFinish({ loads: loadsOf(plan, recorded), sets: recorded });

  // The clock's number and what it counts.
  const [big, label, tone] = complete ? [clockText((last!.at - sets[0]!.at) / 1000), tx('total time'), c.ink]
    : lead !== null ? [String(lead), tx('Get ready'), c.accent]
    : onClock ? [clockText(Math.ceil(toNext)), window < total - 1 ? tx('until set {n}', { n: window + 2 }) : tx('left in the last set'), doneThis ? c.teal : c.ink]
    : resting ? (restLeft > 0 ? [clockText(Math.ceil(restLeft)), tx('rest left of {time}', { time: clockText(plan.restSec!) }), c.teal] : [`+${clockText(-restLeft)}`, tx('Rest is over. Get under the bar!'), c.accent])
    : last ? [clockText(since), tx('since your last set'), c.ink]
    : ['0:00', tx('Starts after your first set'), c.mute];

  const scheme = plan.sets.filter((s) => s.lift === cur?.lift);
  const inLift = at - plan.sets.findIndex((s) => s.lift === cur?.lift);
  const mixed = new Set(scheme.map((s) => s.reps)).size > 1;
  const badge = plan.kind === 'max' ? tx('Set {n}', { n: sets.length + 1 })
    : warm ? tx('Warm-up {n}', { n: sets.filter((s) => s.warmUp && (s.lift ?? 0) === (cur?.lift ?? 0)).length + 1 })
    : onClock ? (doneThis ? tx('Set {n} of {total} next', { n: at + 1, total }) : tx('Set {n} of {total}', { n: at + 1, total }))
    : mixed && cur?.reps ? tx('Set of {n}', { n: cur.reps }) : tx('Heavy set {n} of {total}', { n: inLift + 1, total: scheme.length });
  const doneTitle = warm && plan.kind !== 'max' ? tx('Warm-up done') : onClock ? tx('Set {n} done', { n: at + 1 }) : tx('Set done');

  // Newest first; once the heavy sets start, the warm-ups fold into one line.
  const heavyRows = recorded.filter((s) => !s.warmUp), warmRows = recorded.filter((s) => s.warmUp);
  const fold = plan.kind !== 'max' && heavyRows.length > 0 && warmRows.length > 0;
  const rows = [...(fold ? heavyRows : recorded)].reverse();
  const made = recorded.filter((s) => !s.missed).map((s) => s.load);
  const nameOf = (s: LiftSet) => (lifts > 1 ? `${plan.sets.find((p) => p.lift === (s.lift ?? 0))?.name ?? ''} ` : '');

  const round = (label: string, text: string, size: number, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderColor: c.line, backgroundColor: pressed ? c.sand : c.bg, alignItems: 'center', justifyContent: 'center' })}>
      <Text style={{ fontFamily: fonts.medium, fontSize: size * 0.5, lineHeight: size * 0.6, color: c.ink }}>{text}</Text>
    </Pressable>
  );
  const link = (text: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={{ paddingVertical: 6, paddingHorizontal: 10 }}>
      <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: c.teal, textDecorationLine: 'underline' }}>{text}</Text>
    </Pressable>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      <View style={{ alignItems: 'center' }}>
        {sets.length > 0 && !complete ? <Text style={{ position: 'absolute', right: 0, top: 0, fontFamily: fonts.medium, fontSize: 14, color: c.mute, fontVariant: ['tabular-nums'] }}>{tx('{time} total', { time: clockText((now - sets[0]!.at) / 1000) })}</Text> : null}
        <Text accessibilityRole="timer" accessibilityLabel={`${big} ${label}`} style={{ marginTop: 10, fontFamily: fonts.bold, fontSize: 76, lineHeight: 84, color: tone, fontVariant: ['tabular-nums'] }}>{big}</Text>
        <Text style={{ fontFamily: fonts.medium, fontSize: 16, color: tone === c.accent ? c.accentSoftInk : c.mute, textAlign: 'center' }}>{label}</Text>
      </View>
      {onClock && lead === null && !complete ? (
        <View style={{ height: 12, borderRadius: 6, backgroundColor: c.line, overflow: 'hidden' }}><View style={{ height: 12, width: `${Math.min(100, (100 * (run - window * every)) / every)}%`, backgroundColor: c.teal }} /></View>
      ) : null}
      {!screenOn ? <Small style={{ textAlign: 'center', color: c.accentSoftInk }}>{tx('Your phone may dim. Set Auto-Lock to Never while you train.')}</Small> : null}
      {lifts > 1 && !complete ? <Text style={{ fontFamily: fonts.bold, fontSize: 22, color: c.ink, textAlign: 'center' }}>{cur?.name}</Text> : null}
      {heavy && plan.kind === 'sets' && !complete ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
          {scheme.map((s, i) => (
            <Text key={i} style={{ fontFamily: fonts.bold, fontSize: 17, paddingHorizontal: 13, paddingVertical: 3, borderRadius: 999, overflow: 'hidden',
              backgroundColor: i < inLift ? c.teal : i === inLift ? c.accent : c.sand, color: i < inLift ? c.bg : i === inLift ? c.accentInk : c.mute }}>{s.reps ?? i + 1}</Text>
          ))}
        </View>
      ) : null}

      <View style={{ zIndex: 10 }} onLayout={(e) => { box.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }; }}>
        {complete ? (
          <View style={{ minHeight: 180, borderRadius: 28, backgroundColor: c.tealSoft, borderWidth: 3, borderColor: c.teal, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 18 }}>
            <Text style={{ fontSize: 44, color: c.teal }}>✓</Text>
            <Text style={{ fontFamily: fonts.bold, fontSize: 30, color: c.tealInk, textAlign: 'center' }}>{tx('All done!')}</Text>
            <Text style={{ fontFamily: fonts.medium, fontSize: 18, color: c.teal, textAlign: 'center' }}>{tx('Tap Finish to log it.')}</Text>
          </View>
        ) : (
          <View style={{ backgroundColor: c.card, borderWidth: 3, borderColor: c.accent, borderRadius: 28, paddingHorizontal: 16, paddingVertical: 14, gap: 10, alignItems: 'center' }}>
            <Text accessibilityLiveRegion="polite" style={{ fontFamily: fonts.bold, fontSize: 19, color: c.accentInk, backgroundColor: c.accent, paddingHorizontal: 18, paddingVertical: 5, borderRadius: 999, overflow: 'hidden' }}>{badge}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
              {round(tx('{n} less', { n: `${step} ${t.units}` }), '−', 58, () => setLoad(load - step))}
              <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', flex: 1, minWidth: 0 }}>
                <TextInput accessibilityLabel={tx('Weight ({units})', { units: t.units })} value={d.load} keyboardType="decimal-pad" selectTextOnFocus maxLength={6}
                  onChangeText={(v) => setD((x) => ({ ...x, load: v.replace(/[^\d.,]/g, '') }))}
                  style={{ fontFamily: fonts.bold, fontSize: 58, lineHeight: 66, height: 70, padding: 0, color: c.ink, textAlign: 'center', width: Math.max(2, d.load.length) * 36 + 12, fontVariant: ['tabular-nums'] }} />
                <Text style={{ fontFamily: fonts.medium, fontSize: 20, color: c.mute, marginLeft: 6 }}>{t.units}</Text>
              </View>
              {round(tx('{n} more', { n: `${step} ${t.units}` }), '+', 58, () => setLoad(load + step))}
            </View>
            {plan.kind === 'max' || warm ? (
              <View style={{ flexDirection: 'row', gap: 8, width: '100%' }}>
                {jumps.map((n) => (
                  <Pressable key={n} accessibilityRole="button" accessibilityLabel={tx('{n} more', { n: `${n} ${t.units}` })} onPress={() => setLoad(load + n)}
                    style={({ pressed }) => ({ flex: 1, height: 44, borderRadius: 22, backgroundColor: c.accentSoft, opacity: pressed ? 0.7 : 1, alignItems: 'center', justifyContent: 'center' })}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: c.accentSoftInk }}>+{n}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
              {round(tx('One rep less'), '−', 44, () => setReps(reps - 1))}
              <Text style={{ fontFamily: fonts.bold, fontSize: 22, minWidth: 90, textAlign: 'center', color: c.ink }}>{tp(reps, 'rep', 'reps')}</Text>
              {round(tx('One rep more'), '+', 44, () => setReps(reps + 1))}
            </View>
          </View>
        )}
        <Confetti burst={burst.n} x={box.current.w / 2} y={box.current.h / 2} big={burst.big} />
      </View>

      {complete ? null : doneThis ? (
        <Text style={{ fontFamily: fonts.medium, fontSize: 18, lineHeight: 24, color: c.teal, textAlign: 'center', paddingVertical: 8 }}>{tx('Set {n} is in. Rest until the beep.', { n: at })}</Text>
      ) : lead !== null ? null : (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable accessibilityRole="button" onPress={() => record(false)} disabled={!load}
            style={({ pressed }) => ({ flex: 1, minHeight: 68, borderRadius: 34, backgroundColor: c.accent, opacity: !load ? 0.5 : pressed ? 0.85 : 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 })}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 24, color: c.accentInk, textAlign: 'center' }}>{doneTitle}</Text>
          </Pressable>
          {warm && plan.kind !== 'max' ? null : (
            <Pressable accessibilityRole="button" onPress={() => record(true)} disabled={!load}
              style={({ pressed }) => ({ width: 116, minHeight: 68, borderRadius: 34, borderWidth: 1.5, borderColor: c.line, backgroundColor: pressed ? c.sand : c.card, alignItems: 'center', justifyContent: 'center' })}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: c.mute }}>{tx('Missed')}</Text>
            </Pressable>
          )}
        </View>
      )}
      {warm && plan.kind !== 'max' ? (
        <Pressable accessibilityRole="button" onPress={plan.kind === 'clock' ? startClock : goHeavy}
          style={({ pressed }) => ({ minHeight: 56, borderRadius: 28, borderWidth: 2.5, borderColor: c.accent, backgroundColor: pressed ? c.accentSoft : c.card, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 })}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 18, color: c.ink, textAlign: 'center' }}>{plan.kind === 'clock' ? tx('Start clock: set 1 of {total}', { total }) : tx('Make this heavy set 1 of {total}', { total: scheme.length })}</Text>
        </Pressable>
      ) : null}
      {plan.kind === 'clock' && !complete ? (
        <Small style={{ textAlign: 'center' }}>{onClock ? tx('The clock runs by itself and beeps 3, 2, 1. Change the weight only if the bar changes.') : tx('{total} sets, one every {time}. Warm up first, then start the clock.', { total, time: clockText(every) })}</Small>
      ) : plan.restSec && !complete ? <Small style={{ textAlign: 'center' }}>{tx('Rest {time} between heavy sets. Get under the bar at the long beep.', { time: clockText(plan.restSec) })}</Small> : null}

      <View style={{ flexGrow: 1, borderTopWidth: 1, borderColor: c.line, paddingTop: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12, paddingBottom: 4 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: c.mute }}>{tx('Your sets')}{made.length && lifts === 1 ? ` · ${tx('top {n}', { n: `${Math.max(...made)} ${t.units}` })}` : ''}</Text>
          {recorded.length ? <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: c.mute }}>{tx('Rest before')}</Text> : null}
        </View>
        {rows.map((s, i) => <SetRow key={rows.length - i} text={`${nameOf(s)}${setText(s)}`} set={s} />)}
        {fold ? <SetRow text={`${tx('Warm-up')} · ${tp(warmRows.length, 'set', 'sets')} · ${Math.max(...warmRows.map((s) => s.load))} ${t.units}`} mute /> : null}
        {!recorded.length ? <Text style={{ fontFamily: fonts.body, fontSize: 16, color: c.mute, paddingHorizontal: 12, paddingVertical: 6 }}>
          {t.last ? `${tx('Last time: {score}', { score: t.last.score })}${lastSets ? ` · ${tp(lastSets.length, 'set', 'sets')}` : ''}` : tx('Warm-up sets count too, if you want to see them later.')}</Text> : null}
        <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 6 }}>
          {canUndo ? link(tx('Undo last set'), undo) : null}
          {backToWarmUp ? link(tx('Back to warm-up'), () => setD((x) => ({ ...x, warm: true }))) : null}
          {recorded.length || onClock ? link(sure ? tx('Tap again to erase these sets') : tx('Start over'), startOver) : null}
        </View>
      </View>
      {complete ? <Button title={tx('Finish and log')} onPress={finish} style={{ minHeight: 60, borderRadius: 30 }} />
        : <Button kind="quiet" title={plan.kind === 'max' ? tx('Finish and log') : tx('Finish early and log')} onPress={finish} style={{ borderRadius: 26 }} />}
    </ScrollView>
  );
}

/** One line of a sets table: "275 × 1" and the rest before it. Shared by the timer, the log and the workout page. */
export function SetRow({ text, set, mute, top, small }: { text: string; set?: LiftSet; mute?: boolean; top?: boolean; small?: boolean }) {
  const { c } = useTheme();
  const { t: tx } = useI18n();
  const size = small ? 14 : 17;
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 6, paddingHorizontal: small ? 6 : 12, paddingVertical: small ? 3 : 5, borderRadius: 10, backgroundColor: top ? c.accentSoft : 'transparent' }}>
      <Text style={{ flexShrink: 1, fontFamily: top ? fonts.bold : fonts.body, fontSize: size, color: top ? c.accentSoftInk : mute || set?.missed ? c.mute : c.ink, fontVariant: ['tabular-nums'] }}>{text}{set?.missed ? ` ${tx('missed')}` : ''}</Text>
      {set ? <Text style={{ fontFamily: fonts.body, fontSize: size, color: top ? c.accentSoftInk : c.mute, fontVariant: ['tabular-nums'] }}>{set.restSec !== undefined ? clockText(set.restSec) : ''}</Text> : null}
    </View>
  );
}

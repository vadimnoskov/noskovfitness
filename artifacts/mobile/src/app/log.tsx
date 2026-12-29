import { noteWorkoutLogged } from '@/lib/app-icon';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useScreenOn } from '@/lib/keep-awake';
import type { AppChallengeLogged, LiftSet, LogResultInput } from '@workspace/api-zod';
import { ChallengeLogged } from '@/components/challenge';
import { track } from '@/lib/activity';
import { logTarget, noteSavedOn } from '@/lib/log-target';
import { forgetLike } from '@/lib/live';
import { useAuth } from '@/lib/auth';
import { newClientId, submit } from '@/lib/outbox';
import { fonts, useTheme } from '@/lib/theme';
import { Button, Card, ErrorNote, Field, H2, P, Screen, Seg, Small } from '@/components/ui';
import { useI18n } from '@/lib/i18n';
import { shareToWhatsApp } from '@/lib/whatsapp';
import { SetRow } from '@/components/lift-clock';
import { liftFacts, loadsOf, madeHeavy, mergeSets, readSets, setText, setsToText, withRests } from '@/lib/lifting';
import { clearDraft } from '@/lib/lift-draft';

const num = (s: string) => { const v = Number(s.replace(',', '.')); return s.trim() && Number.isFinite(v) ? v : undefined; };

/** The log sheet: the score the workout asks for, Rx or scaled (with the weights used), notes. Saved offline first. */
export default function Log() {
  useScreenOn();
  const t = logTarget();
  const router = useRouter();
  const { c } = useTheme();
  const { t: tx, tp, locale } = useI18n();
  // Filled in from the workout clock when the person comes from "Let's go", or from the saved result when editing.
  const pre = t?.prefill;
  const ed = t?.edit;
  const es = ed?.score;
  const str = (v: number | undefined) => (v !== undefined && v !== null ? String(v) : '');
  const preTime = es?.timeSec ?? (pre?.timeSec && t?.log.scoreType === 'time' ? pre.timeSec : undefined);
  const [min, setMin] = useState(preTime ? String(Math.floor(preTime / 60)) : ''); const [sec, setSec] = useState(preTime ? String(preTime % 60) : '');
  const [capped, setCapped] = useState(ed ? !ed.completed && t?.log.scoreType === 'time' : !!(preTime && t?.log.capMin && preTime > t.log.capMin * 60));
  const [rounds, setRounds] = useState(es ? str(es.rounds) : pre?.rounds ? String(pre.rounds) : ''); const [reps, setReps] = useState(str(es?.reps));
  const [distance, setDistance] = useState(str(es?.distanceM)); const [calories, setCalories] = useState(str(es?.calories));
  const [rx, setRx] = useState(ed ? ed.rx : !t?.indoor);
  const [notes, setNotes] = useState(ed?.notes ?? pre?.notes ?? '');
  // Share a new result of your own with your pod (on by default; the pod sees the score and these words, not your notes).
  const { me } = useAuth();
  const own = !!me && t?.athleteId === me.user.id;
  const [share, setShare] = useState(true);
  const [podMessage, setPodMessage] = useState('');
  // "Already done?" on a past day: was that today, or on the day itself? No guess, the answer decides where it shows.
  const [doneOn, setDoneOn] = useState<string | null>(t?.askDate ? null : t?.date ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<{ lines: string[]; queued: boolean; challenge?: AppChallengeLogged | null } | null>(null);
  const clientId = useMemo(newClientId, []);

  // One box per set (strength), lift after lift.
  const sets = useMemo(() => (t?.log.lifts ?? []).flatMap((l) => Array.from({ length: l.sets }, (_, k) => ({ name: l.name, k }))), [t]);
  // A max day ("Back Squat : 1 Rep Max") has no fixed sets: one box for the day's heaviest weight.
  const oneLoad = sets.length === 0;
  const [loads, setLoads] = useState<string[]>((es?.loads ?? pre?.loads ?? []).map(String));
  // A heavy day's sets (decision 0062), optional: from the timer, the saved result, or typed ("45x10, 95x5, 255"). On a
  // max day the text holds every set; on 5-5-5-5-5 it holds the warm-ups and the boxes above hold the heavy sets.
  const plan = t?.log.lift ?? null;
  const recorded = useMemo(() => es?.sets ?? pre?.sets ?? [], [es, pre]);
  const bareReps = plan?.kind === 'max' ? plan.maxReps ?? 1 : plan?.sets[0]?.reps ?? 1;
  const inText = useMemo(() => (plan?.kind === 'max' ? recorded : recorded.filter((s) => s.warmUp)), [plan, recorded]);
  const [setsText, setSetsText] = useState(() => setsToText(inText, bareReps, tx('missed')));
  const [fixing, setFixing] = useState(!recorded.length);
  const read = readSets(setsText, bareReps);
  const typeSets = (v: string) => {
    setSetsText(v); setError(null);
    if (plan?.kind !== 'max') return;
    const best = loadsOf(plan, readSets(v, bareReps).sets);
    if (best.length) setLoads(best.map(String));
  };
  const liftSets = (): LiftSet[] => {
    if (!plan) return [];
    const typed = withRests(read.sets, inText);
    return plan.kind === 'max' ? typed : mergeSets(plan, typed, recorded, sets.map((_, k) => num(loads[k] ?? '')));
  };
  // One weight box per distinct weighted movement; it applies to every line of that movement.
  const weighted = useMemo(() => {
    const out: { name: string; value: number; unit: 'lb' | 'kg'; all: number[] }[] = [];
    for (const m of t?.log.movements ?? []) {
      if (!m.load) continue;
      const same = out.find((w) => w.name === m.name && w.value === m.load!.value && w.unit === m.load!.unit);
      if (same) same.all.push(m.index); else out.push({ name: m.name, value: m.load.value, unit: m.load.unit, all: [m.index] });
    }
    return out;
  }, [t]);
  const [used, setUsed] = useState<Record<number, string>>(() => {
    // Editing a scaled result: the weights it was saved with.
    if (!ed || ed.rx) return {};
    const sex = me?.user.sex === 'female' ? 'female' : 'male';
    const out: Record<number, string> = {};
    weighted.forEach((w, i) => { const u = ed.used.find((x) => x.index === w.all[0]); if (u && u[sex] !== w.value) out[i] = String(u[sex]); });
    return out;
  });

  if (!t) return <Screen><ErrorNote message={tx('Open a workout first.')} /></Screen>;
  const type = t.log.scoreType;
  const cap = t.log.capMin;

  // Opened, saved or left without saving (decision 0074).
  const logged = useRef(false);
  const workout = t?.workoutId;
  useEffect(() => {
    if (!workout) return;
    track('log_open', { workout, from: ed ? 'edit' : pre ? 'clock' : 'card', edit: !!ed });
    return () => { if (!logged.current) track('log_left', { workout }); };
  }, [workout]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    setError(null);
    if (!doneOn) { setError(tx('Choose the day you did it.')); return; }
    const timeSec = (num(min) ?? 0) * 60 + (num(sec) ?? 0) || undefined;
    if (type === 'time' && !capped && cap && timeSec && timeSec > cap * 60) { setError(tx("That's over the {cap}:00 time cap. If you didn't finish, switch on \"Hit the time cap\" and enter your reps.", { cap })); return; }
    if (plan && read.bad.length) { setError(tx('Check your sets. This part isn\'t clear: {x}', { x: read.bad.join(', ') })); return; }
    const everySet = liftSets();
    const score: LogResultInput['score'] = {
      timeSec, rounds: num(rounds), reps: num(reps), calories: num(calories),
      distanceM: num(distance) !== undefined ? Math.round(num(distance)!) : undefined,
      loads: sets.length > 1 && (t.log.lifts?.length ?? 0) > 1 ? sets.map((_, k) => num(loads[k] ?? '') ?? 0) : loads.map(num).filter((x): x is number => x !== undefined),
      ...(everySet.length ? { sets: everySet } : {}),
    };
    if (type === 'load' && !score.loads?.some((x) => x > 0)) { setError(oneLoad ? tx('Enter your heaviest weight.') : tx('Enter at least one weight.')); return; }
    const scaled = rx ? [] : weighted.flatMap((w, i) => (num(used[i] ?? '') !== undefined ? w.all.map((index) => ({ index, value: num(used[i]!)!, unit: w.unit })) : []));
    setBusy(true);
    try {
      const out = await submit({
        clientId, title: t.title, queuedAt: new Date().toISOString(),
        athleteId: t.athleteId, date: doneOn, dateChosen: true, workoutId: t.workoutId, ...(t.dayId ? { dayId: t.dayId } : {}),
        asPrescribed: rx && !t.indoor, ...(t.indoor ? { indoor: true } : {}), completed: type !== 'time' || !capped, score, ...(scaled.length ? { loads: scaled } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        ...(ed ? { resultId: ed.resultId, ...(ed.scaling && !t.indoor ? { scaling: ed.scaling } : {}) } : {}),
        ...(own && share && !ed ? { shareToPod: true, ...(podMessage.trim() ? { podMessage: podMessage.trim().slice(0, 1000) } : {}) } : {}),
      });
      if (own && !ed) void noteWorkoutLogged();
      if (plan) clearDraft(t);
      logged.current = true;
      if (own && !ed) noteSavedOn(doneOn);
      if (out !== 'queued') forgetLike('today:');
      track('log_saved', { workout: t.workoutId, offline: out === 'queued', edit: !!ed });
      setSaved(out === 'queued' ? { lines: [], queued: true } : { lines: out.comparison, queued: false, challenge: out.challenge ?? null });
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };

  if (saved) {
    return (
      <Screen>
        <Card tone="teal">
          <H2>{saved.queued ? tx('Saved on this phone') : tx('Saved')}</H2>
          {saved.queued ? <P>{tx("You're offline. It will be sent when you're back online.")}</P> : saved.lines.map((l, i) => <P key={i}>{l}</P>)}
        </Card>
        {own && saved.challenge ? <ChallengeLogged c={saved.challenge} /> : null}
        {own && !saved.queued ? (
          <Card>
            <H2>{tx('Tell your friends')}</H2>
            <Button kind="teal" title={tx('Share to WhatsApp')} onPress={() => void shareToWhatsApp(saved.challenge?.counted
              ? tx('Challenge workout {n} of {goal} done 💪 Training with Noskov Fitness.', { n: saved.challenge.count, goal: saved.challenge.goal })
              : tx("Done: {title} 💪 Training with Noskov Fitness.", { title: t.title }))} />
          </Card>
        ) : null}
        <Button title={tx('Done')} onPress={() => router.back()} />
      </Screen>
    );
  }

  const setsField = () => {
    const typed = plan!.kind === 'max' ? loadsOf(plan!, read.sets)[0] : undefined;
    return (
      <>
        <Field label={plan!.kind === 'max' ? tx('All your sets (optional)') : tx('Warm-up sets (optional)')} value={setsText} onChangeText={typeSets} multiline autoCapitalize="none" autoCorrect={false}
          placeholder={plan!.kind === 'max' ? '45x10, 95x5, 135x3, 185, 205' : '45x10, 95x5, 135x5'} style={{ minHeight: 80, textAlignVertical: 'top', paddingTop: 10 }} />
        <Small>{read.bad.length ? tx('This part isn\'t clear: {x}', { x: read.bad.join(', ') })
          : read.sets.length ? `${tx('Read as {sets}', { sets: tp(read.sets.length, 'set', 'sets') })}${typed !== undefined ? `, ${tx('top {n}', { n: `${typed} ${t.units}` })}` : ''}`
          : tx('Weight x reps, with commas. Add "missed" after a miss.')}</Small>
      </>
    );
  };
  const setsTable = () => {
    const all = liftSets(), f = liftFacts(all);
    const best = madeHeavy(all).find((s) => String(s.load) === (oneLoad ? loads[0] : String(Math.max(...madeHeavy(all).map((x) => x.load)))));
    return (
      <>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <H2 style={{ fontSize: 16 }}>{tp(f.count, 'set', 'sets')}{f.totalSec ? ` · ${tx('{n} min', { n: Math.max(1, Math.round(f.totalSec / 60)) })}` : ''}</H2>
          <Small>{tx('Rest before')}</Small>
        </View>
        <View>{all.map((s, i) => <SetRow key={i} text={`${setText(s)}${s.warmUp ? ` · ${tx('warm-up')}` : ''}`} set={s} top={s === best} />)}</View>
        <Pressable accessibilityRole="button" onPress={() => setFixing(true)} hitSlop={8} style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: c.teal, textDecorationLine: 'underline' }}>{plan!.kind === 'max' ? tx('Fix a set') : tx('Fix a warm-up set')}</Text>
        </Pressable>
      </>
    );
  };

  return (
    <Screen>
      <Card>
        <H2>{t.title}</H2>
        {t.lines.map((l, i) => <Small key={i}>{l}</Small>)}
      </Card>
      {t.askDate ? (
        <Card>
          <H2>{tx('When did you do it?')}</H2>
          <Seg label={tx('When did you do it?')} value={doneOn} onChange={(d) => { setDoneOn(d); setError(null); }}
            options={[{ value: t.askDate, label: new Date(`${t.askDate}T12:00:00`).toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' }) }, { value: t.date, label: tx('Today') }]} />
        </Card>
      ) : null}
      <Card>
        {type === 'time' ? (
          <>
            <Toggle label={tx('Hit the time cap')} value={capped} onChange={setCapped} />
            {capped ? <Field label={`${tx('Reps done at the cap')}${cap ? ` (${cap}:00)` : ''}`} value={reps} onChangeText={setReps} keyboardType="number-pad" />
              : <View style={{ flexDirection: 'row', gap: 10 }}><Field label={tx('Minutes')} value={min} onChangeText={setMin} keyboardType="number-pad" /><Field label={tx('Seconds')} value={sec} onChangeText={setSec} keyboardType="number-pad" /></View>}
          </>
        ) : null}
        {type === 'rounds-reps' ? <View style={{ flexDirection: 'row', gap: 10 }}><Field label={tx('Rounds')} value={rounds} onChangeText={setRounds} keyboardType="number-pad" /><Field label={tx('Extra reps')} value={reps} onChangeText={setReps} keyboardType="number-pad" /></View> : null}
        {type === 'reps' ? <Field label={tx('Reps')} value={reps} onChangeText={setReps} keyboardType="number-pad" /> : null}
        {type === 'distance' ? <Field label={tx('Distance (m)')} value={distance} onChangeText={setDistance} keyboardType="decimal-pad" /> : null}
        {type === 'calories' ? <Field label={tx('Calories')} value={calories} onChangeText={setCalories} keyboardType="number-pad" /> : null}
        {type === 'load' ? (
          <>
            {oneLoad ? (
              <Field label={tx('Heaviest weight today ({units})', { units: t.units })} value={loads.length > 1 ? String(Math.max(...loads.map((l) => num(l) ?? 0))) : loads[0] ?? ''} keyboardType="decimal-pad" onChangeText={(v) => setLoads([v])} />
            ) : (
              <>
                <Small>{tx('Heaviest load for each set ({units})', { units: t.units })}</Small>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                  {sets.map((s, k) => (
                    <Field key={k} label={`${(t.log.lifts?.length ?? 0) > 1 ? `${s.name} ` : ''}${tx('set {n}', { n: s.k + 1 })}`} value={loads[k] ?? ''} keyboardType="decimal-pad"
                      onChangeText={(v) => setLoads((old) => { const n = [...old]; n[k] = v; return n; })} />
                  ))}
                </View>
              </>
            )}
          </>
        ) : null}
        {plan && oneLoad && !recorded.length ? <Small>{tx('This is all you need.')}</Small> : null}
      </Card>
      {plan ? <Card>{fixing ? setsField() : setsTable()}</Card> : null}
      {t.indoor ? (
        <Card tone="teal"><P>{tx("Indoor version. It's saved as scaled and kept apart from your run times.")}</P></Card>
      ) : weighted.length ? (
        <Card>
          <Toggle label={tx('As prescribed (Rx)')} value={rx} onChange={setRx} />
          {!rx ? weighted.map((w, i) => (
            <Field key={i} label={`${w.name}: ${tx('weight used')} (Rx ${w.value} ${w.unit})`} value={used[i] ?? ''} keyboardType="decimal-pad" placeholder={String(w.value)}
              onChangeText={(v) => setUsed((o) => ({ ...o, [i]: v }))} />
          )) : null}
        </Card>
      ) : (
        <Card><Toggle label={tx('As prescribed (Rx)')} value={rx} onChange={setRx} /></Card>
      )}
      <Card>
        <Field label={tx('Notes (optional, for you and your coach)')} value={notes} onChangeText={setNotes} multiline style={{ minHeight: Math.max(80, notes.split('\n').length * 24 + 20), textAlignVertical: 'top', paddingTop: 10 }} />
      </Card>
      {own && !ed ? (
        <Card>
          <Toggle label={tx('Share with my pod')} value={share} onChange={setShare} />
          {share ? <Field label={tx('Say something to your pod (optional)')} value={podMessage} onChangeText={setPodMessage} placeholder={tx('Done before work!')} /> : <Small>{tx('Only you and your coach will see this result.')}</Small>}
        </Card>
      ) : null}
      {error ? <ErrorNote message={error} /> : null}
      <Button title={ed ? tx('Save changes') : tx('Save result')} onPress={save} busy={busy} />
      <Pressable onPress={() => router.back()} style={{ alignItems: 'center', padding: 8 }}><Text style={{ fontFamily: fonts.medium, color: c.mute }}>{tx('Cancel')}</Text></Pressable>
    </Screen>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
      <P>{label}</P>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: c.teal, false: c.line }} />
    </View>
  );
}

import { useMemo, useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useScreenOn } from '@/lib/keep-awake';
import type { LogResultInput } from '@workspace/api-zod';
import { logTarget } from '@/lib/log-target';
import { useAuth } from '@/lib/auth';
import { newClientId, submit } from '@/lib/outbox';
import { fonts, useTheme } from '@/lib/theme';
import { Button, Card, ErrorNote, Field, H2, P, Screen, Small } from '@/components/ui';

const num = (s: string) => { const v = Number(s.replace(',', '.')); return s.trim() && Number.isFinite(v) ? v : undefined; };

/** The log sheet: the score the workout asks for, Rx or scaled (with the weights used), notes. Saved offline first. */
export default function Log() {
  useScreenOn();
  const t = logTarget();
  const router = useRouter();
  const { c } = useTheme();
  // Filled in from the workout clock when the person comes from "Let's go".
  const pre = t?.prefill;
  const preTime = pre?.timeSec && t?.log.scoreType === 'time' ? pre.timeSec : undefined;
  const [min, setMin] = useState(preTime ? String(Math.floor(preTime / 60)) : ''); const [sec, setSec] = useState(preTime ? String(preTime % 60) : '');
  const [capped, setCapped] = useState(!!(preTime && t?.log.capMin && preTime > t.log.capMin * 60));
  const [rounds, setRounds] = useState(pre?.rounds ? String(pre.rounds) : ''); const [reps, setReps] = useState('');
  const [distance, setDistance] = useState(''); const [calories, setCalories] = useState('');
  const [rx, setRx] = useState(!t?.indoor);
  const [notes, setNotes] = useState('');
  // Share a new result of your own with your pod (on by default; the pod sees the score and these words, not your notes).
  const { me } = useAuth();
  const own = !!me && t?.athleteId === me.user.id;
  const [share, setShare] = useState(true);
  const [podMessage, setPodMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<{ lines: string[]; queued: boolean } | null>(null);
  const clientId = useMemo(newClientId, []);

  // One box per set (strength), lift after lift.
  const sets = useMemo(() => (t?.log.lifts ?? []).flatMap((l) => Array.from({ length: l.sets }, (_, k) => ({ name: l.name, k }))), [t]);
  const [loads, setLoads] = useState<string[]>([]);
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
  const [used, setUsed] = useState<Record<number, string>>({});

  if (!t) return <Screen><ErrorNote message="Open a workout first." /></Screen>;
  const type = t.log.scoreType;
  const cap = t.log.capMin;

  const save = async () => {
    setError(null);
    const timeSec = (num(min) ?? 0) * 60 + (num(sec) ?? 0) || undefined;
    if (type === 'time' && !capped && cap && timeSec && timeSec > cap * 60) { setError(`That's over the ${cap}:00 time cap. If you didn't finish, switch on "Hit the time cap" and enter your reps.`); return; }
    const score: LogResultInput['score'] = {
      timeSec, rounds: num(rounds), reps: num(reps), calories: num(calories),
      distanceM: num(distance) !== undefined ? Math.round(num(distance)!) : undefined,
      loads: sets.length > 1 && (t.log.lifts?.length ?? 0) > 1 ? sets.map((_, k) => num(loads[k] ?? '') ?? 0) : loads.map(num).filter((x): x is number => x !== undefined),
    };
    const scaled = rx ? [] : weighted.flatMap((w, i) => (num(used[i] ?? '') !== undefined ? w.all.map((index) => ({ index, value: num(used[i]!)!, unit: w.unit })) : []));
    setBusy(true);
    try {
      const out = await submit({
        clientId, title: t.title, queuedAt: new Date().toISOString(),
        athleteId: t.athleteId, date: t.date, workoutId: t.workoutId, ...(t.dayId ? { dayId: t.dayId } : {}),
        asPrescribed: rx && !t.indoor, ...(t.indoor ? { indoor: true } : {}), completed: type !== 'time' || !capped, score, ...(scaled.length ? { loads: scaled } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        ...(own && share ? { shareToPod: true, ...(podMessage.trim() ? { podMessage: podMessage.trim().slice(0, 1000) } : {}) } : {}),
      });
      setSaved(out === 'queued' ? { lines: [], queued: true } : { lines: out.comparison, queued: false });
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };

  if (saved) {
    return (
      <Screen>
        <Card tone="teal">
          <H2>{saved.queued ? 'Saved on this phone' : 'Saved'}</H2>
          {saved.queued ? <P>You're offline. It will be sent when you're back online.</P> : saved.lines.map((l, i) => <P key={i}>{l}</P>)}
        </Card>
        <Button title="Done" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Card>
        <H2>{t.title}</H2>
        {t.lines.map((l, i) => <Small key={i}>{l}</Small>)}
      </Card>
      <Card>
        {type === 'time' ? (
          <>
            <Toggle label="Hit the time cap" value={capped} onChange={setCapped} />
            {capped ? <Field label={`Reps done at the cap${cap ? ` (${cap}:00)` : ''}`} value={reps} onChangeText={setReps} keyboardType="number-pad" />
              : <View style={{ flexDirection: 'row', gap: 10 }}><Field label="Minutes" value={min} onChangeText={setMin} keyboardType="number-pad" /><Field label="Seconds" value={sec} onChangeText={setSec} keyboardType="number-pad" /></View>}
          </>
        ) : null}
        {type === 'rounds-reps' ? <View style={{ flexDirection: 'row', gap: 10 }}><Field label="Rounds" value={rounds} onChangeText={setRounds} keyboardType="number-pad" /><Field label="Extra reps" value={reps} onChangeText={setReps} keyboardType="number-pad" /></View> : null}
        {type === 'reps' ? <Field label="Reps" value={reps} onChangeText={setReps} keyboardType="number-pad" /> : null}
        {type === 'distance' ? <Field label="Distance (m)" value={distance} onChangeText={setDistance} keyboardType="decimal-pad" /> : null}
        {type === 'calories' ? <Field label="Calories" value={calories} onChangeText={setCalories} keyboardType="number-pad" /> : null}
        {type === 'load' ? (
          <>
            <Small>Heaviest load for each set ({t.units})</Small>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {sets.map((s, k) => (
                <Field key={k} label={`${(t.log.lifts?.length ?? 0) > 1 ? `${s.name} ` : ''}set ${s.k + 1}`} value={loads[k] ?? ''} keyboardType="decimal-pad"
                  onChangeText={(v) => setLoads((old) => { const n = [...old]; n[k] = v; return n; })} />
              ))}
            </View>
          </>
        ) : null}
      </Card>
      {t.indoor ? (
        <Card tone="teal"><P>Indoor version. It's saved as scaled and kept apart from your run times.</P></Card>
      ) : weighted.length ? (
        <Card>
          <Toggle label="As prescribed (Rx)" value={rx} onChange={setRx} />
          {!rx ? weighted.map((w, i) => (
            <Field key={i} label={`${w.name}: weight used (Rx ${w.value} ${w.unit})`} value={used[i] ?? ''} keyboardType="decimal-pad" placeholder={String(w.value)}
              onChangeText={(v) => setUsed((o) => ({ ...o, [i]: v }))} />
          )) : null}
        </Card>
      ) : (
        <Card><Toggle label="As prescribed (Rx)" value={rx} onChange={setRx} /></Card>
      )}
      <Card>
        <Field label="Notes (optional, for you and your coach)" value={notes} onChangeText={setNotes} multiline style={{ minHeight: 80, textAlignVertical: 'top', paddingTop: 10 }} />
      </Card>
      {own ? (
        <Card>
          <Toggle label="Share with my pod" value={share} onChange={setShare} />
          {share ? <Field label="Say something to your pod (optional)" value={podMessage} onChangeText={setPodMessage} placeholder="Done before work!" /> : <Small>Only you and your coach will see this result.</Small>}
        </Card>
      ) : null}
      {error ? <ErrorNote message={error} /> : null}
      <Button title="Save result" onPress={save} busy={busy} />
      <Pressable onPress={() => router.back()} style={{ alignItems: 'center', padding: 8 }}><Text style={{ fontFamily: fonts.medium, color: c.mute }}>Cancel</Text></Pressable>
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

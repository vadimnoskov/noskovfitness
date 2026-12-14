import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import type { AppPlanned, AppToday } from '@workspace/api-zod';
import { api, localDate } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { flush, pending } from '@/lib/outbox';
import { setLogTarget } from '@/lib/log-target';
import { fonts, useTheme } from '@/lib/theme';
import { Button, Card, Chip, ErrorNote, Fold, H1, H2, P, Screen, Small } from '@/components/ui';

const shift = (date: string, days: number) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + days); return localDate(d); };
const dayLabel = (date: string) => {
  const today = localDate();
  if (date === today) return 'Today';
  if (date === shift(today, -1)) return 'Yesterday';
  if (date === shift(today, 1)) return 'Tomorrow';
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
};

export default function Today() {
  const { me } = useAuth();
  const { c } = useTheme();
  const router = useRouter();
  const [date, setDate] = useState(localDate());
  const [data, setData] = useState<AppToday | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [waiting, setWaiting] = useState(0);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      await flush();
      setWaiting((await pending()).length);
      setData(await api.today(date));
    } catch (e) { setError((e as Error).message); setWaiting((await pending()).length); }
    finally { setLoading(false); }
  }, [date]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useEffect(() => { setData(null); }, [date]);

  const checkIn = async (n: number) => {
    if (!me || !data) return;
    const next = data.checkIn === n ? 0 : n;
    setData({ ...data, checkIn: next || null });
    await api.checkIn(me.user.id, date, next).catch(() => undefined);
  };

  return (
    <Screen refreshing={loading} onRefresh={load}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous day" onPress={() => setDate(shift(date, -1))} hitSlop={12}><Text style={{ fontSize: 24, color: c.mute }}>‹</Text></Pressable>
        <View style={{ alignItems: 'center' }}>
          <H1>{dayLabel(date)}</H1>
          {date !== localDate() ? <Pressable onPress={() => setDate(localDate())}><Small>Back to today</Small></Pressable> : <Small>{me ? `Hi, ${me.user.name}` : ''}</Small>}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Next day" onPress={() => setDate(shift(date, 1))} hitSlop={12}><Text style={{ fontSize: 24, color: c.mute }}>›</Text></Pressable>
      </View>

      {waiting ? <Card tone="accent"><P>{waiting === 1 ? '1 result is' : `${waiting} results are`} saved on this phone and will be sent when you're back online.</P></Card> : null}
      {error ? <ErrorNote message={error} onRetry={load} /> : null}

      {data ? (
        <>
          <Card>
            <H2>How do you feel today?</H2>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[1, 2, 3, 4, 5].map((n) => {
                const on = data.checkIn === n;
                return (
                  <Pressable key={n} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${n} of 5`} onPress={() => checkIn(n)}
                    style={{ flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.teal : c.sand }}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: on ? '#FFFFFF' : c.ink }}>{n}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Small>1 rough, 5 great. Optional.</Small>
          </Card>

          {data.workouts.length && date === localDate() ? <KeepAwake /> : null}
          {data.workouts.length === 0 ? <Card><H2>Rest day</H2><P mute>Nothing is planned. Recover, walk, stretch.</P></Card> : null}
          {data.workouts.map((w) => (
            <Planned key={w.dayId} w={w} done={data.results.filter((r) => r.workoutId === w.workoutId)} onLog={() => {
              if (!me) return;
              setLogTarget({ athleteId: me.user.id, date, workoutId: w.workoutId, dayId: w.dayId, title: w.title, lines: w.lines, log: w.log, units: me.user.units });
              router.push('/log');
            }} onOpen={() => router.push(`/workout/${w.workoutId}`)} />
          ))}

          {data.results.filter((r) => !data.workouts.some((w) => w.workoutId === r.workoutId)).map((r) => (
            <Card key={r.id}><H2>{r.title}</H2><P>{r.score}{r.rx ? ' Rx' : ' scaled'}</P></Card>
          ))}

          <Button kind="quiet" title="History" onPress={() => router.push('/history')} />
        </>
      ) : null}
    </Screen>
  );
}

function Planned({ w, done, onLog, onOpen }: { w: AppPlanned; done: AppToday['results']; onLog: () => void; onOpen: () => void }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const toggle = (k: string) => setOpen((o) => ({ ...o, [k]: !o[k] }));
  const s = w.stimulus;
  return (
    <View style={{ gap: 10 }}>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Pressable onPress={onOpen} accessibilityRole="link" style={{ flex: 1 }}><H2 style={{ fontSize: 22 }}>{w.title}</H2></Pressable>
          {w.status === 'proposed' ? <Chip label="Not approved yet" tone="accent" /> : null}
        </View>
        {w.asWritten ? <P selectable>{w.asWritten}</P> : w.lines.map((l, i) => <P key={i} selectable style={i === 0 ? { fontWeight: '600' } : undefined}>{l}</P>)}
        {w.location ? <Small>{w.location}</Small> : null}
        {s ? <P mute>{s.intent}{s.window ? ` Expect about ${s.window.min}–${s.window.max} min.` : ''}{s.rounds ? ` About ${s.rounds.min}–${s.rounds.max} rounds.` : ''}</P> : null}
        {w.volumeWarnings.length ? <Card tone="accent"><P>Build up gradually: {w.volumeWarnings.join('; ')}. Consider fewer reps or rounds today.</P></Card> : null}
        {done.length ? done.map((r) => <Chip key={r.id} tone="teal" label={`Logged: ${r.score}${r.rx ? ' Rx' : ' scaled'}`} />) : null}
        <Button title={done.length ? 'Log another result' : 'Log result'} onPress={onLog} />
      </Card>

      {w.changes.length || w.suggestions.length ? (
        <Fold title="Your version" open={!!open.v} onToggle={() => toggle('v')}>
          {w.changes.map((t, i) => <P key={i}>• {t}</P>)}
          {w.suggestions.map((t, i) => <P key={`s${i}`} mute>• {t}</P>)}
        </Fold>
      ) : null}
      <Fold title="Warm-up" right={`${w.warmUp.minutes} min`} open={!!open.w} onToggle={() => toggle('w')}>
        <WarmUpText text={w.warmUp.text} />
      </Fold>
      {w.weaknessWork ? (
        <Fold title={w.weaknessWork.title} open={!!open.k} onToggle={() => toggle('k')}>
          {w.weaknessWork.lines.map((l, i) => <P key={i}>• {l}</P>)}
          <Small>Why: {w.weaknessWork.why}.</Small>
        </Fold>
      ) : null}
      <Fold title="Plan for today" open={!!open.p} onToggle={() => toggle('p')}>
        {w.tips.map((t, i) => <P key={i}>• {t}</P>)}
        {s?.checkpoints.length ? <P>Checkpoints: {s.checkpoints.join(', ')}.</P> : null}
        {s?.scaleIf ? <P mute>Scale {s.scaleIf}.</P> : null}
        {w.best ? <Small>Best: {w.best.score} ({w.best.date}). Done {w.previousCount} time{w.previousCount === 1 ? '' : 's'} before.</Small> : null}
      </Fold>
    </View>
  );
}

/** The screen stays on while today's workout is open, so the workout stays visible (decision 0016). */
function KeepAwake() { useKeepAwake(); return null; }

/** Warm-up text: heading lines, "- " items, plain paragraphs. */
function WarmUpText({ text }: { text: string }) {
  return (
    <>
      {text.split('\n').filter((l) => l.trim()).map((l, i) => l.startsWith('- ')
        ? <P key={i}>• {l.slice(2)}</P>
        : /^[A-Z][^.:]{0,40}$/.test(l.trim()) ? <H2 key={i} style={{ fontSize: 16, marginTop: 6 }}>{l}</H2> : <P key={i} mute>{l}</P>)}
    </>
  );
}

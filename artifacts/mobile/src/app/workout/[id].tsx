import { useCallback, useState } from 'react';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import type { AppWorkout } from '@workspace/api-zod';
import { api, dateWithYear, localDate } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { setLogTarget } from '@/lib/log-target';
import { Button, Card, ErrorNote, H1, H2, P, Screen, Small } from '@/components/ui';
import { DemoStrip } from '@/components/demos';

/** One workout: as written, your results on it and your best, and logging it for today. */
export default function WorkoutPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useAuth();
  const router = useRouter();
  const [w, setW] = useState<AppWorkout | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setW(await api.workout(String(id))); } catch (e) { setError((e as Error).message); }
  }, [id]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  if (error) return <Screen><ErrorNote message={error} onRetry={load} /></Screen>;
  if (!w) return <Screen><Small>Loading…</Small></Screen>;
  return (
    <Screen>
      <H1>{w.title}</H1>
      <Card>
        {w.asWritten ? <P selectable>{w.asWritten}</P> : w.lines.map((l, i) => <P key={i} selectable>{l}</P>)}
        <DemoStrip demos={w.demos} />
        {w.published ? <Small>Published {w.published}</Small> : null}
      </Card>
      {w.best ? <Card tone="teal"><H2>Your best</H2><P>{w.best.score}{w.best.rx ? ' Rx' : ' scaled'} · {dateWithYear(w.best.date)}</P></Card> : null}
      <Button title="Log it for today" onPress={() => {
        if (!me) return;
        setLogTarget({ athleteId: me.user.id, date: localDate(), workoutId: w.id, title: w.title, lines: w.lines, log: w.log, units: me.user.units });
        router.push('/log');
      }} />
      {w.results.length ? <H2>Your results</H2> : <P mute>You haven't done this one yet.</P>}
      {w.results.map((r) => (
        <Card key={r.id}><P>{r.score}{r.rx ? ' Rx' : ' scaled'}{r.completed ? '' : ' (capped)'}</P><Small>{dateWithYear(r.date)}{r.notes ? ` · ${r.notes}` : ''}</Small></Card>
      ))}
    </Screen>
  );
}

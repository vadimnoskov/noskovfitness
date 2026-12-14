import { useCallback, useState } from 'react';
import { Pressable } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import type { AppResult } from '@workspace/api-zod';
import { api } from '@/lib/api';
import { Card, ErrorNote, H1, H2, P, Screen, Small } from '@/components/ui';

/**
 * Progress (decision 0016: a recent win with evidence, not a fixed claim). For now: your latest results; wins and
 * your own benchmarks come next. The full Fitness page stays in the console (decision 0022).
 */
export default function Progress() {
  const router = useRouter();
  const [results, setResults] = useState<AppResult[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try { const h = await api.history({}); setResults(h.results.slice(0, 15)); setTotal(h.total); } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  return (
    <Screen refreshing={loading} onRefresh={load}>
      <H1>Progress</H1>
      {error ? <ErrorNote message={error} onRetry={load} /> : null}
      {results ? <Small>{total} results logged. Wins and benchmarks are coming next.</Small> : null}
      {results?.map((r) => (
        <Pressable key={r.id} onPress={() => router.push(`/workout/${r.workoutId}`)} accessibilityRole="link">
          <Card>
            <H2>{r.title}</H2>
            <P>{r.score}{r.rx ? ' Rx' : ' scaled'}{r.completed ? '' : ' (capped)'}</P>
            <Small>{r.date}</Small>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

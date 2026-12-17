import { useCallback, useEffect, useState } from 'react';
import { Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import type { AppResult } from '@workspace/api-zod';
import { api } from '@/lib/api';
import { Button, Card, ErrorNote, Field, H2, P, Screen, Small } from '@/components/ui';
import { useI18n } from '@/lib/i18n';
import { dateWithYear } from '@/lib/api';

export default function History() {
  const router = useRouter();
  const { t } = useI18n();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<AppResult[]>([]);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async (offset = 0) => {
    setLoading(true); setError(null);
    try { const h = await api.history({ q: q.trim() || undefined, offset }); setResults((old) => (offset ? [...old, ...h.results] : h.results)); setMore(h.more); }
    catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }, [q]);
  // Search as you type, after a short pause.
  useEffect(() => { const t = setTimeout(() => { void load(0); }, 300); return () => clearTimeout(t); }, [load]);
  return (
    <Screen>
      <Field label={t('Search')} value={q} onChangeText={setQ} placeholder="Fran, thruster, 2025-08-19…" autoCapitalize="none" />
      {error ? <ErrorNote message={error} onRetry={() => load(0)} /> : null}
      {results.map((r) => (
        <Pressable key={r.id} onPress={() => router.push(`/workout/${r.workoutId}`)} accessibilityRole="link">
          <Card>
            <H2>{r.title}</H2>
            <P>{r.score}{r.rx ? ' Rx' : ` ${t('scaled')}`}{r.completed ? '' : ` ${t('(capped)')}`}</P>
            <Small>{dateWithYear(r.date)}{r.notes ? ` · ${r.notes}` : ''}</Small>
          </Card>
        </Pressable>
      ))}
      {!loading && !results.length && !error ? <P mute>{t('No results yet.')}</P> : null}
      {more ? <Button kind="quiet" title={t('More')} busy={loading} onPress={() => load(results.length)} /> : null}
    </Screen>
  );
}

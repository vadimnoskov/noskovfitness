import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { AppNearbyPods } from '@workspace/api-zod';
import { api } from '@/lib/api';
import { fonts, useTheme } from '@/lib/theme';
import { Button, Card, ErrorNote, Field, H2, Loading, P, Screen, Small } from '@/components/ui';

/**
 * Pods near you (decision 0037): your ZIP code, then small pods within 50 miles you can ask to join. Olga or Vadim say
 * yes. Other members never see your ZIP; a pod shows its name, its size and about how far it is.
 */
export default function Nearby() {
  const { c } = useTheme();
  const [d, setD] = useState<AppNearbyPods | null>(null);
  const [zip, setZip] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    try { const v = await api.nearbyPods(); setD(v); setZip(v.zip ?? ''); setEditing(!v.zip); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const act = async (key: string, input: Parameters<typeof api.nearbyPodsAction>[0]) => {
    setBusy(key); setError(null);
    try { const v = await api.nearbyPodsAction(input); setD(v); setZip(v.zip ?? ''); if (input.action === 'zip') setEditing(!v.zip); }
    catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  };
  if (!d) return error ? <Screen><ErrorNote message={error} onRetry={load} /></Screen> : <Loading />;
  const asked = d.request;

  return (
    <Screen onRefresh={load} refreshing={false}>
      <P>Find a small pod of people who live near you, so you can cheer each other on, and meet up if you like.</P>

      <Card>
        <H2>Your ZIP code</H2>
        {editing ? (
          <>
            <Field label="ZIP code" value={zip} onChangeText={setZip} placeholder="33431" keyboardType="number-pad" maxLength={10} autoComplete="postal-code" textContentType="postalCode"
              returnKeyType="done" onSubmitEditing={() => void act('zip', { action: 'zip', zip })} />
            <Button title="Find pods near me" busy={busy === 'zip'} disabled={!zip.trim()} onPress={() => void act('zip', { action: 'zip', zip })} />
          </>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 17, color: c.ink }}>{d.zip}{d.area ? ` · ${d.area}` : ''}</Text>
            <Pressable accessibilityRole="button" onPress={() => setEditing(true)} style={{ minHeight: 40, justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: c.teal }}>Change</Text>
            </Pressable>
          </View>
        )}
        <Small>Only Olga and Vadim see it. Other members just see that a pod is about so many miles away.</Small>
      </Card>

      {asked ? (
        <Card tone="teal">
          <H2>You asked to join {asked.podName}</H2>
          <P>Olga or Vadim will say yes soon, usually within a day. Your Pod tab changes when they do.</P>
          <Button kind="quiet" title="Take back my ask" busy={busy === 'cancel'} onPress={() => void act('cancel', { action: 'cancel' })} />
        </Card>
      ) : null}

      {d.zip ? (
        d.pods.length ? (
          <Card>
            <H2>Pods within {d.radiusMiles} miles</H2>
            {d.inPod ? <Small>You're in a pod now. If you join another one, you move to it.</Small> : null}
            {d.pods.map((p) => {
              const mine = asked?.podId === p.id;
              return (
                <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.sand }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: c.ink }}>{p.name}</Text>
                    <Small>{p.people ? `${p.people} ${p.people === 1 ? 'person' : 'people'}` : 'new pod'} · {p.distance}{p.area ? ` · ${p.area}` : ''}</Small>
                  </View>
                  {mine ? (
                    <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: c.tealInk }}>Asked</Text>
                  ) : (
                    <Button kind="teal" title={asked ? 'Ask instead' : 'Ask to join'} busy={busy === p.id} disabled={!!busy}
                      onPress={() => void act(p.id, { action: 'ask', podId: p.id })} style={{ minHeight: 44, paddingHorizontal: 14 }} />
                  )}
                </View>
              );
            })}
          </Card>
        ) : (
          <Card>
            <H2>No pods near you yet</H2>
            <P mute>Nobody within {d.radiusMiles} miles has a pod yet. {d.inPod ? 'Your pod stays as it is.' : 'Olga or Vadim will place you in one with similar goals.'} Know someone nearby? Invite them, and once you're both in, Olga or Vadim can start a pod for you.</P>
          </Card>
        )
      ) : null}
      {error ? <ErrorNote message={error} /> : null}
    </Screen>
  );
}

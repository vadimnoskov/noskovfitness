import { useCallback, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import type { AppPod, AppPodPost } from '@workspace/api-zod';
import { api, localDate } from '@/lib/api';
import { fonts, useTheme } from '@/lib/theme';
import { Card, ErrorNote, H2, P, Screen, Small } from '@/components/ui';

const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h`;
  const d = Math.round(h / 24);
  return d < 7 ? `${d} d` : new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

/**
 * Pod (decision log 2026-12-13): a small group, not a public feed. This week's grid of who trained, then the pod chat:
 * posts (shared results show their score), a 💪 cheer, comments. Phase 1: the family pod; photos come later.
 */
export default function Pod() {
  const { c } = useTheme();
  const [data, setData] = useState<AppPod | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);
  const today = localDate();

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try { setData(await api.pod(today)); } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }, [today]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const patch = (id: string, f: (p: AppPodPost) => AppPodPost | null) =>
    setData((d) => d ? { ...d, posts: d.posts.map((p) => (p.id === id ? f(p) : p)).filter((p): p is AppPodPost => !!p) } : d);

  const send = async () => {
    const body = draft.trim();
    if (!body) return;
    setPosting(true); setError(null);
    try { const p = await api.podPost(body); setDraft(''); setData((d) => d ? { ...d, posts: [p, ...d.posts] } : d); }
    catch (e) { setError((e as Error).message); } finally { setPosting(false); }
  };

  if (data && !data.pod) {
    return (
      <Screen refreshing={loading} onRefresh={load}>
        <Title c={c} title="Pod" sub="" />
        <Card><H2>You're not in a pod yet</H2><P mute>Olga or Vadim will place you in a small group with similar goals. You'll see who trained, cheer each other and answer Olga's question.</P></Card>
      </Screen>
    );
  }

  return (
    <Screen refreshing={loading} onRefresh={load}>
      <Title c={c} title={data?.pod?.name ?? 'Pod'} sub={data?.pod ? `${data.pod.kind === 'family' ? 'Family pod' : 'Your pod'} · ${data.pod.members.length} ${data.pod.members.length === 1 ? 'person' : 'people'}` : ''} />
      {error ? <ErrorNote message={error} onRetry={load} /> : null}

      {data ? (
        <>
          <Card>
            <H2>This week</H2>
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row' }}>
                <View style={{ width: 70 }} />
                {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <Text key={i} style={{ flex: 1, textAlign: 'center', fontFamily: fonts.medium, fontSize: 12, color: c.mute }}>{d}</Text>)}
              </View>
              {data.week.map((m) => (
                <View key={m.athleteId} style={{ flexDirection: 'row', alignItems: 'center' }} accessibilityLabel={`${m.name}: trained ${m.trained.filter(Boolean).length} days this week`}>
                  <Text numberOfLines={1} style={{ width: 70, fontFamily: fonts.bold, fontSize: 13, color: c.ink }}>{m.name}</Text>
                  {m.trained.map((on, i) => {
                    const d = new Date(`${data.weekStart}T12:00:00`); d.setDate(d.getDate() + i);
                    const isToday = localDate(d) === today;
                    const rest = m.rest[i] && !on;
                    return (
                      <View key={i} style={{ flex: 1, alignItems: 'center' }}>
                        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: on ? c.teal : rest ? 'transparent' : c.sand,
                          borderWidth: isToday ? 2 : rest ? 1.5 : 0, borderColor: isToday ? c.accent : c.line, borderStyle: rest && !isToday ? 'dashed' : 'solid' }} />
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>
            <Small>Filled = trained. Dashed = rest day.</Small>
          </Card>

          <Card>
            <H2>Pod chat</H2>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
              <TextInput value={draft} onChangeText={setDraft} placeholder="Say something to your pod" placeholderTextColor={c.mute} accessibilityLabel="Message your pod" multiline maxLength={1000}
                style={{ flex: 1, fontFamily: fonts.body, fontSize: 16, color: c.ink, backgroundColor: c.bg, borderWidth: 1.5, borderColor: c.line, borderRadius: 12, minHeight: 44, paddingHorizontal: 12, paddingVertical: 10 }} />
              <Pressable accessibilityRole="button" onPress={send} disabled={posting || !draft.trim()}
                style={{ backgroundColor: c.tealBtn, borderRadius: 12, minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', opacity: posting || !draft.trim() ? 0.5 : 1 }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: '#FFFFFF' }}>Post</Text>
              </Pressable>
            </View>
            {data.posts.length === 0 ? <Small>No posts yet. Share a result when you log it, or say hi.</Small> : null}
            {data.posts.map((p) => <Post key={p.id} p={p} patch={patch} onError={setError} />)}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

function Title({ c, title, sub }: { c: ReturnType<typeof useTheme>['c']; title: string; sub: string }) {
  return (
    <View>
      <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 28, lineHeight: 34, color: c.ink }}>{title}</Text>
      {sub ? <Small style={{ fontSize: 14 }}>{sub}</Small> : null}
    </View>
  );
}

function Post({ p, patch, onError }: { p: AppPodPost; patch: (id: string, f: (p: AppPodPost) => AppPodPost | null) => void; onError: (m: string) => void }) {
  const { c } = useTheme();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reply, setReply] = useState('');
  const [sure, setSure] = useState(false);

  const cheer = async () => {
    patch(p.id, (x) => ({ ...x, cheered: !x.cheered, cheers: x.cheers + (x.cheered ? -1 : 1) }));
    try { const s = await api.podCheer(p.id); patch(p.id, (x) => ({ ...x, cheered: s.cheered, cheers: s.cheers })); }
    catch (e) { onError((e as Error).message); }
  };
  const comment = async () => {
    const body = reply.trim();
    if (!body) return;
    try { const cm = await api.podComment(p.id, body); setReply(''); patch(p.id, (x) => ({ ...x, comments: [...x.comments, cm] })); }
    catch (e) { onError((e as Error).message); }
  };
  const remove = async () => {
    if (!sure) { setSure(true); setTimeout(() => setSure(false), 4000); return; }
    try { await api.podDelete({ postId: p.id }); patch(p.id, () => null); } catch (e) { onError((e as Error).message); }
  };
  const chip = (label: string, on: boolean, onPress: () => void, a11y?: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} accessibilityState={{ selected: on }} onPress={onPress}
      style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: 999, justifyContent: 'center', backgroundColor: on ? c.accentSoft : c.sand }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: on ? c.accentSoftInk : c.ink }}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={{ borderTopWidth: 1, borderTopColor: c.sand, paddingTop: 12, gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.sand, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.bold, color: c.ink }}>{p.author.name.slice(0, 1)}</Text>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: c.ink }}>{p.author.name} <Text style={{ fontFamily: fonts.body, fontSize: 12, color: c.mute }}>{ago(p.createdAt)}</Text></Text>
          {p.body ? <Text selectable style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: c.ink }}>{p.body}</Text> : null}
          {p.result ? (
            <Pressable accessibilityRole="link" onPress={() => router.push(`/workout/${p.result!.workoutId}`)} style={{ alignSelf: 'flex-start' }}>
              <Text style={{ backgroundColor: c.tealSoft, color: c.tealInk, fontFamily: fonts.bold, fontSize: 13, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' }}>{p.result.title} · {p.result.score}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 6, paddingLeft: 46, flexWrap: 'wrap' }}>
        {chip(`💪 ${p.cheers}`, p.cheered, cheer, p.cheered ? 'Take back your cheer' : 'Cheer')}
        {chip(`Comment${p.comments.length ? ` · ${p.comments.length}` : ''}`, false, () => setOpen(!open))}
        {p.mine ? chip(sure ? 'Tap again to delete' : 'Delete', false, remove) : null}
      </View>
      {open ? (
        <View style={{ paddingLeft: 46, gap: 6 }}>
          {p.comments.map((cm) => (
            <View key={cm.id} style={{ backgroundColor: c.sand, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 }}>
              <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: c.ink }}><Text style={{ fontFamily: fonts.bold }}>{cm.author.name}</Text> {cm.body}</Text>
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <TextInput value={reply} onChangeText={setReply} placeholder="Write a reply" placeholderTextColor={c.mute} accessibilityLabel="Reply" maxLength={1000} onSubmitEditing={comment}
              style={{ flex: 1, fontFamily: fonts.body, fontSize: 15, color: c.ink, backgroundColor: c.bg, borderWidth: 1.5, borderColor: c.line, borderRadius: 12, minHeight: 40, paddingHorizontal: 10 }} />
            <Pressable accessibilityRole="button" onPress={comment} disabled={!reply.trim()}
              style={{ backgroundColor: c.tealBtn, borderRadius: 12, minHeight: 40, paddingHorizontal: 14, justifyContent: 'center', opacity: reply.trim() ? 1 : 0.5 }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: '#FFFFFF' }}>Reply</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

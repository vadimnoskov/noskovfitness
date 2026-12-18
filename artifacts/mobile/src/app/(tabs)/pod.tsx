import { useCallback, useState } from 'react';
import { Image, Pressable, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { AppPod, AppPodPost } from '@workspace/api-zod';
import { useLive } from '@/lib/live';
import { ChallengeBoard } from '@/components/challenge';
import type { AppChallengeBoard } from '@workspace/api-zod';
import { api, localDate } from '@/lib/api';
import { fonts, useTheme } from '@/lib/theme';
import { Avatar, Button, Card, ErrorNote, H2, P, Screen, Small } from '@/components/ui';
import { pickPhoto as pickLibraryPhoto } from '@/lib/pick-photo';
import { clearPodUnread } from '@/lib/pod-unread';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';

/** "Olga", "Olga and Sasha", "Olga, Sasha and Vadim". */
type T = ReturnType<typeof useI18n>['t'];
const nameList = (n: string[], t: T) => (n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} ${t('and')} ${n[n.length - 1]}`);

const ago = (iso: string, t: T, locale: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (m < 1) return t('just now');
  if (m < 60) return t('{n} min', { n: m });
  const h = Math.round(m / 60);
  if (h < 24) return t('{n} h', { n: h });
  const d = Math.round(h / 24);
  return d < 7 ? t('{n} d', { n: d }) : new Date(iso).toLocaleDateString(locale, { month: 'short', day: 'numeric' });
};

/**
 * Pod (decision log 2026-12-13): a small group, not a public feed. This week's grid of who trained, then the pod chat:
 * posts (shared results show their score), a 💪 cheer, comments. Olga's question for the week is pinned on top; new
 * bests post by themselves; photos and @mentions (decision 0029).
 */
export default function Pod() {
  const { c } = useTheme();
  const { t, tp } = useI18n();
  const router = useRouter();
  const [data, setData] = useState<AppPod | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);
  const [photo, setPhoto] = useState<{ uri: string; base64: string } | null>(null);
  // The challenge pod (decision 0039): the board instead of the week grid, and the chat folded (it's optional).
  const [board, setBoard] = useState<AppChallengeBoard | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [boardOpen, setBoardOpen] = useState(false);
  const today = localDate();
  const names = (data?.pod?.members ?? []).map((m) => m.name.split(' ')[0]!).filter(Boolean);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [pod, b] = await Promise.all([api.pod(today), api.challenge(today).catch(() => null)]);
      setData(pod); setBoard(b?.challenge ? b : null); clearPodUnread();
    } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }, [today]);
  useLive(load);
  // Coaches and family members in a challenge keep their own pod (decision 0041): there the board folds above the usual Pod.
  const inChallengePod = !!board?.challenge && !!data?.pod && board.challenge.podId === data.pod.id;

  // Newest activity first: a new comment moves its post to the top, as in Facebook groups.
  const patch = (id: string, f: (p: AppPodPost) => AppPodPost | null) =>
    setData((d) => d ? { ...d, posts: d.posts.map((p) => (p.id === id ? f(p) : p)).filter((p): p is AppPodPost => !!p)
      .sort(byPinThenActivity) } : d);

  const send = async () => {
    const body = draft.trim();
    if (!body && !photo) return;
    setPosting(true); setError(null);
    try {
      const p = await api.podPost(body, photo?.base64); setDraft(''); setPhoto(null);
      setData((d) => d ? { ...d, posts: [p, ...d.posts].sort(byPinThenActivity) } : d);
    } catch (e) { setError((e as Error).message); } finally { setPosting(false); }
  };
  // A photo from the library, made small before it's sent (1280 px on the long side, JPEG).
  const pickPhoto = async () => {
    try {
      const out = await pickLibraryPhoto();
      if (out) setPhoto(out);
    } catch (e) { setError(t("That photo didn't work: {why}", { why: (e as Error).message })); }
  };
  const pin = async (id: string, pinned: boolean) => {
    try { await api.podPin(id, pinned); await load(); } catch (e) { setError((e as Error).message); }
  };
  const pinned = data?.posts.find((p) => p.pinned);

  if (data && !data.pod) {
    return (
      <Screen refreshing={loading} onRefresh={load}>
        <Title c={c} title={t('Pod')} sub="" />
        <Card><H2>{t("You're not in a pod yet")}</H2><P mute>{t("Olga or Vadim will place you in a small group with similar goals. You'll see who trained, cheer each other and answer Olga's question.")}</P></Card>
        <Card>
          <H2>{t('Pods near you')}</H2>
          <P mute>{t('Rather be with people who live nearby? Add your ZIP code and ask to join a pod close to you.')}</P>
          <Button kind="teal" title={t('Find a pod near me')} onPress={() => router.push('/nearby')} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen refreshing={loading} onRefresh={load}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Title c={c} title={data?.pod?.name ?? t('Pod')} sub={data?.pod ? `${data.pod.kind === 'family' ? t('Family pod') : t('Your pod')} · ${tp(data.pod.members.length, 'person', 'people')}` : ''} />
        </View>
        {data?.pod && data.pod.kind !== 'family' ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/invite')} style={({ pressed }) => ({ minHeight: 40, paddingHorizontal: 14, borderRadius: 999, backgroundColor: c.accent, opacity: pressed ? 0.85 : 1, justifyContent: 'center' })}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: c.accentInk }}>+ {t('Invite')}</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? <ErrorNote message={error} onRetry={load} /> : null}

      {data ? (
        <>
          {inChallengePod ? <ChallengeBoard b={board!} /> : null}
          {board && !inChallengePod ? (boardOpen ? <Pressable accessibilityRole="button" onPress={() => setBoardOpen(false)}><ChallengeBoard b={board} /></Pressable> : (
            <Pressable accessibilityRole="button" onPress={() => setBoardOpen(true)}>
              <Card>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <H2>{t(board.challenge!.name)}</H2>
                  <Small>{t('{n} of {goal}', { n: board.challenge!.count, goal: board.challenge!.goal })} · {t('See the board')} ▼</Small>
                </View>
              </Card>
            </Pressable>
          )) : null}
          {inChallengePod ? null : <Card>
            <H2>{t('This week')}</H2>
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row' }}>
                <View style={{ width: 92 }} />
                {t('M T W T F S S').split(' ').map((d, i) => <Text key={i} style={{ flex: 1, textAlign: 'center', fontFamily: fonts.medium, fontSize: 12, color: c.mute }}>{d}</Text>)}
              </View>
              {data.week.map((m) => (
                <View key={m.athleteId} style={{ flexDirection: 'row', alignItems: 'center' }} accessibilityLabel={`${m.name}: ${t('trained {days} this week', { days: tp(m.trained.filter(Boolean).length, 'day', 'days') })}`}>
                  <View style={{ width: 92, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Avatar name={m.name} photo={data.pod?.members.find((x) => x.id === m.athleteId)?.photo} size={22} />
                    <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.bold, fontSize: 13, color: c.ink }}>{m.name}</Text>
                  </View>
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
            <Small>{t('Filled = trained. Dashed = rest day.')}</Small>
          </Card>}

          {pinned ? (
            <Card tone="accent">
              <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: c.accentSoftInk }}>📌 {t('Pinned by {name}', { name: pinned.author.name.split(' ')[0]! })}{pinned.comments.length ? ` · ${tp(pinned.comments.length, 'answer', 'answers')}` : ''}</Text>
              <Post p={pinned} patch={patch} onError={setError} names={names} canPin={data.canPin} onPin={pin} top />
            </Card>
          ) : null}

          {inChallengePod && !chatOpen ? (
            <Pressable accessibilityRole="button" onPress={() => setChatOpen(true)}>
              <Card>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <H2>{t('Pod chat')}</H2>
                  <Small>{data.posts.some((p) => p.isNew || p.comments.some((cm) => cm.isNew)) ? t('New messages') : ''} ▼</Small>
                </View>
              </Card>
            </Pressable>
          ) : <Card>
            <H2>{t('Pod chat')}</H2>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
              <TextInput value={draft} onChangeText={setDraft} placeholder={t('Say something to your pod')} placeholderTextColor={c.mute} accessibilityLabel={t('Message your pod')} multiline maxLength={1000}
                style={{ flex: 1, fontFamily: fonts.body, fontSize: 16, color: c.ink, backgroundColor: c.bg, borderWidth: 1.5, borderColor: c.line, borderRadius: 12, minHeight: 44, paddingHorizontal: 12, paddingVertical: 10 }} />
              <Pressable accessibilityRole="button" onPress={send} disabled={posting || (!draft.trim() && !photo)}
                style={{ backgroundColor: c.tealBtn, borderRadius: 12, minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', opacity: posting || (!draft.trim() && !photo) ? 0.5 : 1 }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: '#FFFFFF' }}>{posting ? t('Posting…') : t('Post')}</Text>
              </Pressable>
            </View>
            <Mentions text={draft} names={names} onPick={setDraft} />
            {photo ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Image source={{ uri: photo.uri }} style={{ width: 72, height: 72, borderRadius: 10 }} accessibilityLabel={t('Photo to post')} />
                <Pressable accessibilityRole="button" onPress={() => setPhoto(null)} style={{ minHeight: 36, justifyContent: 'center' }}>
                  <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: c.mute }}>{t('Remove photo')}</Text>
                </Pressable>
              </View>
            ) : data.photos ? (
              <Pressable accessibilityRole="button" onPress={pickPhoto} style={{ alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: c.mute }}>📷 {t('Add a photo')}</Text>
              </Pressable>
            ) : null}
            {data.posts.length === 0 ? <Small>{t('No posts yet. Share a result when you log it, or say hi.')}</Small> : null}
            {data.posts.some((p) => p.isNew || p.comments.some((cm) => cm.isNew)) ? <Small>{t('New since your last visit is marked in orange. Newest activity is on top.')}</Small> : null}
            {data.posts.filter((p) => !p.pinned).map((p) => <Post key={p.id} p={p} patch={patch} onError={setError} names={names} canPin={data.canPin} onPin={pin} />)}
          </Card>}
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

const byPinThenActivity = (a: AppPodPost, b: AppPodPost) => Number(b.pinned) - Number(a.pinned) || Date.parse(b.lastActivity) - Date.parse(a.lastActivity);

/** Typing "@" or "@Ol" offers the pod's names; a tap finishes the name. */
function Mentions({ text, names, onPick }: { text: string; names: string[]; onPick: (t: string) => void }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const m = /(^|\s)@([\p{L}\p{N}_-]*)$/u.exec(text);
  if (!m) return null;
  const part = m[2]!.toLowerCase();
  const hits = names.filter((n) => n.toLowerCase().startsWith(part) && n.toLowerCase() !== part);
  if (!hits.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }} accessibilityLabel={t('Mention someone')}>
      {hits.map((n) => (
        <Pressable key={n} accessibilityRole="button" onPress={() => onPick(`${text.slice(0, text.length - m[2]!.length)}${n} `)}
          style={{ minHeight: 32, paddingHorizontal: 10, borderRadius: 999, justifyContent: 'center', backgroundColor: c.tealSoft }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: c.tealInk }}>@{n}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Text with @Name of a pod member in bold teal. */
function Rich({ body, names, style }: { body: string; names: string[]; style: object }) {
  const { c } = useTheme();
  const parts = body.split(/(@[\p{L}\p{N}_-]+)/u);
  return (
    <Text selectable style={style}>
      {parts.map((t, i) => (t.startsWith('@') && names.some((n) => n.toLowerCase() === t.slice(1).toLowerCase())
        ? <Text key={i} style={{ fontFamily: fonts.bold, color: c.tealInk }}>{t}</Text> : t))}
    </Text>
  );
}

function Post({ p, patch, onError, names, canPin, onPin, top }: {
  p: AppPodPost; patch: (id: string, f: (p: AppPodPost) => AppPodPost | null) => void; onError: (m: string) => void;
  names: string[]; canPin: boolean; onPin: (id: string, pinned: boolean) => void; top?: boolean;
}) {
  const { c } = useTheme();
  const { t, tp, locale } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false); // the reply box
  const [all, setAll] = useState(!!top); // every comment, not just the latest 3 (all answers on the pinned question)
  const first = (useAuth().me?.user.name ?? '').split(' ')[0] ?? '';
  const [reply, setReply] = useState('');
  const [sure, setSure] = useState(false);

  const cheer = async () => {
    patch(p.id, (x) => ({ ...x, cheered: !x.cheered, cheers: x.cheers + (x.cheered ? -1 : 1), cheeredBy: x.cheered ? x.cheeredBy.filter((n) => n !== first) : [...x.cheeredBy, first] }));
    try { const s = await api.podCheer(p.id); patch(p.id, (x) => ({ ...x, cheered: s.cheered, cheers: s.cheers })); }
    catch (e) { onError((e as Error).message); }
  };
  const comment = async () => {
    const body = reply.trim();
    if (!body) return;
    try { const cm = await api.podComment(p.id, body); setReply(''); patch(p.id, (x) => ({ ...x, comments: [...x.comments, cm], lastActivity: cm.createdAt })); }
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
        <Avatar name={p.author.name} photo={p.author.photo} size={36} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: c.ink }}>{p.author.name} <Text style={{ fontFamily: fonts.body, fontSize: 12, color: c.mute }}>{ago(p.createdAt, t, locale)}</Text>
            {p.isNew ? <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: c.accentSoftInk }}>  ● {t('New')}</Text> : null}</Text>
          {p.kind === 'best' ? <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: c.accentSoftInk }}>🎉 {t('NEW BEST')}</Text> : null}
          {p.body ? <Rich body={p.body} names={names} style={{ fontFamily: fonts.body, fontSize: top ? 17 : 15, lineHeight: top ? 24 : 21, color: c.ink }} /> : null}
          {p.photo ? <Image source={{ uri: p.photo }} resizeMode="cover" accessibilityLabel={t('Photo from {name}', { name: p.author.name })} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 12, backgroundColor: c.sand }} /> : null}
          {p.result ? (
            <Pressable accessibilityRole="link" onPress={() => router.push(`/workout/${p.result!.workoutId}`)} style={{ alignSelf: 'flex-start' }}>
              <Text style={{ backgroundColor: c.tealSoft, color: c.tealInk, fontFamily: fonts.bold, fontSize: 13, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' }}>{p.result.title} · {p.result.score}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 6, paddingLeft: 46, flexWrap: 'wrap' }}>
        {chip(`💪 ${p.cheers}`, p.cheered, cheer, p.cheered ? t('Take back your cheer') : t('Cheer'))}
        {chip(t('Comment'), open, () => setOpen(!open))}
        {canPin ? chip(p.pinned ? t('Unpin') : t('Pin'), false, () => onPin(p.id, !p.pinned), p.pinned ? t('Unpin from the top') : t("Pin to the top as this week's question")) : null}
        {p.mine ? chip(sure ? t('Tap again to delete') : t('Delete'), false, remove) : null}
      </View>
      {p.cheeredBy.length ? <Small style={{ paddingLeft: 46 }}>💪 {t('from {names}', { names: nameList(p.cheeredBy, t) })}</Small> : null}
      {/* Comments show open, like a Facebook group: the latest 3, and the rest a tap away. */}
      {p.comments.length || open ? (
        <View style={{ paddingLeft: 46, gap: 6 }}>
          {p.comments.length > 3 && !all ? (
            <Pressable accessibilityRole="button" onPress={() => setAll(true)} style={{ minHeight: 32, justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: c.mute }}>{t('See earlier: {comments}', { comments: tp(p.comments.length - 3, 'comment', 'comments') })}</Text>
            </Pressable>
          ) : null}
          {(all ? p.comments : p.comments.slice(-3)).map((cm) => (
            <View key={cm.id} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
              <Avatar name={cm.author.name} photo={cm.author.photo} size={28} />
              <View style={{ flex: 1, backgroundColor: cm.isNew ? c.accentSoft : c.sand, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: cm.isNew ? c.accentSoftInk : c.ink }}>{cm.author.name}</Text>
                <Rich body={cm.body} names={names} style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: cm.isNew ? c.accentSoftInk : c.ink }} />
                <Text style={{ fontFamily: fonts.body, fontSize: 11, color: cm.isNew ? c.accentSoftInk : c.mute }}>{ago(cm.createdAt, t, locale)}{cm.isNew ? ` · ${t('New')}` : ''}</Text>
              </View>
            </View>
          ))}
          {!open ? (
            <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={{ minHeight: 32, justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: c.mute }}>{t('Write a reply…')}</Text>
            </Pressable>
          ) : (
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <TextInput value={reply} onChangeText={setReply} placeholder={t('Write a reply')} placeholderTextColor={c.mute} accessibilityLabel={t('Reply')} maxLength={1000} onSubmitEditing={comment} autoFocus
              style={{ flex: 1, fontFamily: fonts.body, fontSize: 15, color: c.ink, backgroundColor: c.bg, borderWidth: 1.5, borderColor: c.line, borderRadius: 12, minHeight: 40, paddingHorizontal: 10 }} />
            <Pressable accessibilityRole="button" onPress={comment} disabled={!reply.trim()}
              style={{ backgroundColor: c.tealBtn, borderRadius: 12, minHeight: 40, paddingHorizontal: 14, justifyContent: 'center', opacity: reply.trim() ? 1 : 0.5 }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: '#FFFFFF' }}>{t('Reply')}</Text>
            </Pressable>
          </View>
          )}
          {open ? <Mentions text={reply} names={names} onPick={setReply} /> : null}
        </View>
      ) : null}
    </View>
  );
}

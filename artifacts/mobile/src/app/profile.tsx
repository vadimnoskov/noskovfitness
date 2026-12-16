import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { useAuth } from '@/lib/auth';
import { fonts, useTheme, type NightMode } from '@/lib/theme';
import { ActivityIndicator } from 'react-native';
import { Avatar, Card, H2, Screen, Seg, Small } from '@/components/ui';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { pickPhoto } from '@/lib/pick-photo';
import type { PodNotify } from '@workspace/api-zod';
import { refreshPodUnread, setPodNotify, setShareBests, usePodUnread } from '@/lib/pod-unread';

/** Profile and settings, laid out like the prototype: who you are, display, program, account. */
export default function Profile() {
  const { me, signOut, refresh } = useAuth();
  const { c, mode, setMode } = useTheme();
  const router = useRouter();
  const pod = usePodUnread();
  useEffect(() => { if (!pod.notify) void refreshPodUnread(); }, [pod.notify]);
  const name = me?.user.name ?? '';
  const photo = me?.user.photo ?? null;
  const [busy, setBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  // Profile picture: a 512 px square, shown on Today, in the pod chat and to your coach.
  const changePhoto = async (remove = false) => {
    setPhotoError(null);
    try {
      const picked = remove ? null : await pickPhoto({ square: true, max: 512, compress: 0.8 });
      if (!remove && !picked) return;
      setBusy(true);
      await api.setPhoto(picked ? picked.base64 : null);
      await refresh();
    } catch (e) { setPhotoError((e as Error).message); } finally { setBusy(false); }
  };
  const row = (left: string, right: string, onPress?: () => void, danger?: boolean) => (
    <Pressable key={left} onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 48, borderTopWidth: 1, borderTopColor: c.sand }}>
      <Text style={{ fontFamily: fonts.medium, fontSize: 16, color: danger ? c.danger : c.ink }}>{left}</Text>
      <Text style={{ fontFamily: fonts.body, fontSize: 15, color: c.mute }}>{right}{onPress ? '  ›' : ''}</Text>
    </Pressable>
  );
  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={photo ? 'Change your picture' : 'Add a picture'} disabled={busy || !me?.photos}
          onPress={() => void changePhoto()} style={{ width: 72, height: 72 }}>
          <Avatar name={name} photo={photo} size={72} tone="teal" />
          {busy ? <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 36, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color="#FFFFFF" /></View> : null}
          {me?.photos && !busy ? (
            <View style={{ position: 'absolute', right: -2, bottom: -2, width: 26, height: 26, borderRadius: 13, backgroundColor: c.accent, borderWidth: 2, borderColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 17, color: c.accentInk }}>+</Text>
            </View>
          ) : null}
        </Pressable>
        <View style={{ flex: 1, gap: 2 }}>
          <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 26, color: c.ink }}>{name}</Text>
          <Small>{me?.user.isCoach ? 'Coach' : 'Family and staff'}</Small>
          {me?.photos ? (
            <View style={{ flexDirection: 'row', gap: 16 }}>
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => void changePhoto()} style={{ minHeight: 32, justifyContent: 'center' }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: c.teal }}>{photo ? 'Change picture' : 'Add a picture'}</Text>
              </Pressable>
              {photo ? (
                <Pressable accessibilityRole="button" disabled={busy} onPress={() => void changePhoto(true)} style={{ minHeight: 32, justifyContent: 'center' }}>
                  <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: c.mute }}>Remove</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
      {photoError ? <Small style={{ color: c.danger }}>{photoError}</Small> : null}

      <Card>
        <H2>Display</H2>
        <View>
          <Text style={{ fontFamily: fonts.medium, fontSize: 16, color: c.ink }}>Night colors</Text>
          <Small>Black background and softer colors in the evening</Small>
        </View>
        <Seg<NightMode> label="Night colors" value={mode} onChange={setMode}
          options={[{ value: 'auto', label: 'Evening' }, { value: 'night', label: 'Always' }, { value: 'day', label: 'Off' }]} />
        <Small>The screen stays on while a workout is open, so the clock stays visible.</Small>
      </Card>

      <Card>
        <H2>Pod</H2>
        <View>
          <Text style={{ fontFamily: fonts.medium, fontSize: 16, color: c.ink }}>Badge on the Pod tab</Text>
          <Small>What counts as new since you last opened your pod</Small>
        </View>
        <Seg<PodNotify> label="Pod badge" value={pod.notify} onChange={(v) => void setPodNotify(v)}
          options={[{ value: 'all', label: 'Everything' }, { value: 'mine', label: 'Replies to me' }, { value: 'none', label: 'Off' }]} />
        <Small>{pod.notify === 'mine' ? 'Badge: comments on your posts, in conversations you joined or that @mention you, and 💪 on your posts.' : pod.notify === 'none' ? 'Badge off. New things still show in orange when you open the Pod.' : 'Badge: new posts, comments, and 💪 on your posts.'}</Small>
        <View style={{ marginTop: 6 }}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 16, color: c.ink }}>Share my new bests</Text>
          <Small>When you beat your old score on a workout, it's posted to your pod so they can cheer</Small>
        </View>
        <Seg<string> label="Share my new bests" value={pod.shareBests === null ? null : pod.shareBests ? 'on' : 'off'} onChange={(v) => void setShareBests(v === 'on')}
          options={[{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]} />
        {me?.user.isCoach ? null : <View style={{ marginTop: 6 }}>{row('Pods near you', 'by ZIP code', () => router.push('/nearby'))}</View>}
      </Card>

      <Card>
        <H2>Program</H2>
        <View>
          {row('Current program', me?.program.name ?? '')}
          {row('Your answers', 'equipment, days, goals', () => router.push('/intake'))}
          {row('Invite a friend', 'they join your pod', () => router.push('/invite'))}
          {row('Units', me?.user.units ?? 'lb')}
          {row('History', '', () => router.push('/history'))}
        </View>
      </Card>

      <Card>
        <H2>Account</H2>
        <View>
          {row('Membership', me?.membership.label ?? '', () => router.push('/membership'))}
          {row('Pause membership', me?.pausedUntil ? `paused until ${new Date(`${me.pausedUntil}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : '', () => router.push('/pause'))}
          {row('Sign out', '', () => { void signOut(); }, true)}
        </View>
      </Card>
      {me?.user.isCoach ? null : (
        <Pressable accessibilityRole="button" onPress={() => router.push('/delete-account')} style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 }}>
          <Small style={{ textDecorationLine: 'underline' }}>Delete my account</Small>
        </Pressable>
      )}
      <Small style={{ textAlign: 'center' }}>Noskov Fitness {Constants.expoConfig?.version ?? ''} · family alpha</Small>
    </Screen>
  );
}

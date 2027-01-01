import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { useAuth } from '@/lib/auth';
import { fonts, useTheme, type NightMode } from '@/lib/theme';
import { ActivityIndicator } from 'react-native';
import { Avatar, Button, Card, H2, Screen, Seg, Small } from '@/components/ui';
import { AppIconTile } from '@/components/app-icon-tile';
import { canAddIcon } from '@/lib/app-icon';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { pickPhoto } from '@/lib/pick-photo';
import type { PodNotify } from '@workspace/api-zod';
import { useI18n } from '@/lib/i18n';
import { InviteCard } from '@/components/invite-card';
import { DetailsCard } from '@/components/details-card';
import { updatePublishedAt } from '@/lib/app-update';
import { NameCard } from '@/components/name-card';
import { ParkCard } from '@/components/park-card';
import { useClockStyle, type ClockStyle } from '@/lib/clock-style';
import { refreshPodUnread, setPodNotify, setShareBests, usePodUnread } from '@/lib/pod-unread';

/** Profile and settings, laid out like the prototype: who you are, display, program, account. */
export default function Profile() {
  const published = updatePublishedAt(); // which over-the-air version this phone runs
  const { me, signOut, refresh } = useAuth();
  const { c, mode, setMode } = useTheme();
  const [clockStyle, setClockStyle] = useClockStyle();
  const { t, lang, setLang, locale } = useI18n();
  const [langError, setLangError] = useState<string | null>(null);
  // Saved on the server too, so it follows you to any phone (decision 0038).
  const chooseLang = async (l: 'en' | 'ru') => {
    const before = lang;
    setLang(l); setLangError(null);
    try { await api.setLanguage(l); await refresh(); } catch (e) { setLang(before); setLangError((e as Error).message); }
  };
  const router = useRouter();
  const workouts = me?.features.workouts !== false;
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
        <Pressable accessibilityRole="button" accessibilityLabel={photo ? t('Change your picture') : t('Add a picture')} disabled={busy || !me?.photos}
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
          <Small>{me?.user.isCoach ? t('Coach') : me?.membership.state === 'family' ? t('Family and staff') : t('Member')}</Small>
          {me?.photos ? (
            <View style={{ flexDirection: 'row', gap: 16 }}>
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => void changePhoto()} style={{ minHeight: 32, justifyContent: 'center' }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: c.teal }}>{photo ? t('Change picture') : t('Add a picture')}</Text>
              </Pressable>
              {photo ? (
                <Pressable accessibilityRole="button" disabled={busy} onPress={() => void changePhoto(true)} style={{ minHeight: 32, justifyContent: 'center' }}>
                  <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: c.mute }}>{t('Remove')}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
      {photoError ? <Small style={{ color: c.danger }}>{photoError}</Small> : null}

      {me?.user.isCoach ? null : <InviteCard />}

      {canAddIcon() ? (
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <AppIconTile size={52} label={false} />
            <View style={{ flex: 1, gap: 2 }}>
              <H2>{t('App icon on your phone')}</H2>
              <Small>{t('Open your workouts with one tap from the Home Screen.')}</Small>
            </View>
          </View>
          <Button kind="quiet" title={t('Show me how')} onPress={() => router.push(`/home-icon?l=${lang}`)} />
        </Card>
      ) : null}

      <NameCard key={name} />

      <Card>
        <H2>{t('Language')}</H2>
        <Small>{t("Menus, tips and Olga's notes. Movement names stay in English, as in any gym.")}</Small>
        <Seg<'en' | 'ru'> label={t('Language')} value={lang} onChange={(v) => void chooseLang(v)}
          options={[{ value: 'en', label: 'English' }, { value: 'ru', label: 'Русский' }]} />
        {langError ? <Small style={{ color: c.danger }}>{langError}</Small> : null}
      </Card>

      {workouts ? <ParkCard /> : null}

      {workouts ? <DetailsCard /> : null}

      <Card>
        <H2>{t('Display')}</H2>
        <View>
          <Text style={{ fontFamily: fonts.medium, fontSize: 16, color: c.ink }}>{t('Night colors')}</Text>
          <Small>{t('Black background and softer colors in the evening')}</Small>
        </View>
        <Seg<NightMode> label={t('Night colors')} value={mode} onChange={setMode}
          options={[{ value: 'auto', label: t('Evening') }, { value: 'night', label: t('Always') }, { value: 'day', label: t('Off') }]} />
        <Small>{t('The screen stays on while a workout is open, so the clock stays visible.')}</Small>
        {workouts ? (
          <>
            <View>
              <Text style={{ fontFamily: fonts.medium, fontSize: 16, color: c.ink }}>{t('Workout clock')}</Text>
              <Small>{t("With videos shows Olga's demo clip for the movement you're on. Simple timer shows the whole workout instead.")}</Small>
            </View>
            <Seg<ClockStyle> label={t('Workout clock')} value={clockStyle} onChange={setClockStyle}
              options={[{ value: 'videos', label: t('With videos') }, { value: 'simple', label: t('Simple timer') }]} />
          </>
        ) : null}
      </Card>

      <Card>
        <H2>{t('Pod')}</H2>
        <View>
          <Text style={{ fontFamily: fonts.medium, fontSize: 16, color: c.ink }}>{t('Badge on the Pod tab')}</Text>
          <Small>{t('What counts as new since you last opened your pod')}</Small>
        </View>
        <Seg<PodNotify> label={t('Pod badge')} value={pod.notify} onChange={(v) => void setPodNotify(v)}
          options={[{ value: 'all', label: t('Everything') }, { value: 'mine', label: t('Replies to me') }, { value: 'none', label: t('Off') }]} />
        <Small>{pod.notify === 'mine' ? t('Badge: comments on your posts, in conversations you joined or that @mention you, and 💪 on your posts.') : pod.notify === 'none' ? t('Badge off. New things still show in orange when you open the Pod.') : t('Badge: new posts, comments, and 💪 on your posts.')}</Small>
        <View style={{ marginTop: 6 }}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 16, color: c.ink }}>{t('Share my new bests')}</Text>
          <Small>{t("When you beat your old score on a workout, it's posted to your pod so they can cheer")}</Small>
        </View>
        <Seg<string> label={t('Share my new bests')} value={pod.shareBests === null ? null : pod.shareBests ? 'on' : 'off'} onChange={(v) => void setShareBests(v === 'on')}
          options={[{ value: 'on', label: t('On') }, { value: 'off', label: t('Off') }]} />
        {me?.user.isCoach ? null : <View style={{ marginTop: 6 }}>{row(t('Pods near you'), t('by ZIP code'), () => router.push('/nearby'))}</View>}
      </Card>

      <Card>
        <H2>{t('Program')}</H2>
        <View>
          {workouts ? row(t('Current program'), t(me?.program.name ?? '')) : null}
          {workouts ? row(t('Your answers'), t('equipment, days, goals'), () => router.push('/intake')) : null}
          {row(t('Units'), me?.user.units ?? 'lb')}
          {row(t('History'), '', () => router.push('/history'))}
          {me?.features.journal ? row(t('Food'), t('settings'), () => router.push('/journal-settings')) : null}
        </View>
      </Card>

      <Card>
        <H2>{t('Account')}</H2>
        <View>
          {row(t('Membership'), t(me?.membership.label ?? ''), () => router.push('/membership'))}
          {row(t('Pause membership'), me?.pausedUntil ? t('paused until {date}', { date: new Date(`${me.pausedUntil}T12:00:00`).toLocaleDateString(locale, { month: 'short', day: 'numeric' }) }) : '', () => router.push('/pause'))}
          {row(t('Sign out'), '', () => { void signOut(); }, true)}
        </View>
      </Card>
      {me?.user.isCoach ? null : (
        <Pressable accessibilityRole="button" onPress={() => router.push('/delete-account')} style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 }}>
          <Small style={{ textDecorationLine: 'underline' }}>{t('Delete my account')}</Small>
        </Pressable>
      )}
      <Small style={{ textAlign: 'center' }}>Noskov Fitness {Constants.expoConfig?.version ?? ''} · {t('family alpha')}{published ? ` · ${published.toLocaleString(locale, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}</Small>
    </Screen>
  );
}

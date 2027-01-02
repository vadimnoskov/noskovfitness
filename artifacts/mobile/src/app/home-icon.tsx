import { useEffect, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { fonts, useTheme } from '@/lib/theme';
import { Button, Small } from '@/components/ui';
import { AppIconTile } from '@/components/app-icon-tile';
import { AddPhoneIcon, AddSquareIcon, CloseIcon, DotsIcon, LinesIcon, ShareIcon } from '@/components/icons';
import { phoneKind, useInstall } from '@/lib/app-icon';
import { inAppName, phoneWords, placeOf, type Place } from '@/lib/icon-steps';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';

/**
 * How to put the app on the phone's screen (decision 0079): only the steps for the browser it is open in, one tap each,
 * with a picture of the button. Inside Instagram and the like it first leads to the real browser; that opens this same
 * page there, signed out, in the language of ?l=. On Android the browser can often add the icon itself.
 */
export default function AppIcon() {
  const { c } = useTheme();
  const { t, lang, setLang } = useI18n();
  const { me } = useAuth();
  const { l } = useLocalSearchParams<{ l?: string }>();
  const router = useRouter();
  const phone = phoneKind();
  // On a computer there's no phone to look at: both kinds, to choose from.
  const [other, setOther] = useState<'iphone' | 'android' | null>(phone ? null : 'iphone');
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const place: Place | 'iphone' = other === 'android' ? 'android' : other === 'iphone' ? 'iphone' : placeOf(ua, phone!);
  const kind = other ?? phone!;
  const w = phoneWords(typeof navigator === 'undefined' ? '' : navigator.language ?? '');
  const { can, install } = useInstall();
  const [added, setAdded] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (!me && (l === 'en' || l === 'ru') && l !== lang) setLang(l); }, [l, me]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const link = () => `${Platform.OS === 'web' ? window.location.origin : 'https://app.noskovfitness.com'}/app/home-icon?l=${lang}`;

  const bold = (s: string) => s.split(/\*\*(.+?)\*\*/).map((part, i) => (i % 2 ? <Text key={i} style={{ fontFamily: fonts.bold }}>{part}</Text> : part));
  const chip = (icon: ReactNode, label?: string) => (
    <View style={{ minHeight: 44, minWidth: 44, paddingHorizontal: label ? 14 : 0, borderRadius: 12, backgroundColor: c.sand, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
      {icon}{label ? <Text style={{ fontFamily: fonts.body, fontSize: 15, color: c.ink }}>{label}</Text> : null}
    </View>
  );
  const dots = <View style={{ transform: [{ rotate: '90deg' }] }}><DotsIcon color={c.ink} size={20} /></View>;
  const lines = <LinesIcon color={c.ink} size={20} />;
  type Step = { text: string; pictures?: ReactNode[]; note?: string };
  const share = chip(<ShareIcon color={c.ink} size={20} />, w.share);
  const addIphone: Step = { text: t('Tap **{x}**, then **{y}**.', { x: w.addIphone, y: w.add }), pictures: [chip(<AddSquareIcon color={c.ink} size={20} />, w.addIphone)], note: t('Not there? Scroll down or tap {x}.', { x: w.more }) };
  const icon = <View style={{ marginLeft: -12 }}><AppIconTile size={56} /></View>;
  const openIphone: Step = { text: t("Open **Noskov Fitness** from your phone's screen. Sign in with the same email, we'll send a code."), pictures: [icon] };
  const openAndroid: Step = { text: t("Open **Noskov Fitness** from your phone's screen. If it asks, sign in with the same email."), pictures: [icon] };
  const tapShare: Step = { text: t('Tap **{x}**.', { x: w.share }), pictures: [share] };
  const browser = kind === 'iphone' ? 'Safari' : 'Chrome';
  const inApp = place === 'in-app-iphone' || place === 'in-app-android';
  const leave: Step[] = [
    { text: t('Tap the **three dots** in the corner.'), pictures: [chip(dots)] },
    { text: t('Tap the line that says **browser** or **{browser}**.', { browser }), note: t('The next steps will be there.') },
  ];
  const steps: Record<typeof place, Step[]> = {
    'in-app-iphone': leave, 'in-app-android': leave,
    'safari-lines': [{ text: t('Tap the **three lines** next to the web address.'), pictures: [chip(lines)], note: t('Not there? Go to step 2.') }, tapShare, addIphone, openIphone],
    'safari-dots': [{ text: t('Tap the **three dots** next to the web address.'), pictures: [chip(dots)], note: t('Not there? Go to step 2.') }, tapShare, addIphone, openIphone],
    'safari-share': [{ text: t('Tap **{x}** at the bottom of the screen.', { x: w.share }), pictures: [share] }, addIphone, openIphone],
    'iphone-other': [{ text: t('Tap **{x}** next to the web address.', { x: w.share }), pictures: [share] }, addIphone, openIphone],
    iphone: [{ text: t('Tap the **three lines** or **three dots** next to the web address.'), pictures: [chip(lines), chip(dots)], note: t('Not there? Go to step 2.') }, tapShare, addIphone, openIphone],
    samsung: [{ text: t('Tap the **three lines** at the bottom right.'), pictures: [chip(lines)] }, { text: t('Tap **{x}**, then **{y}**.', { x: w.addPage, y: w.home }) }, { text: t('Tap **{x}**.', { x: w.add }) }, openAndroid],
    android: [{ text: t('Tap the **three dots** at the top right.'), pictures: [chip(<DotsIcon color={c.ink} size={20} />)] }, { text: t('Tap **{x}**.', { x: w.addAndroid }), pictures: [chip(<AddPhoneIcon color={c.ink} size={20} />, w.addAndroid)], note: t('It may also say **{x}**.', { x: w.install }) }, { text: t('Tap **{x}** or **{y}**.', { x: w.install, y: w.add }) }, openAndroid],
  };
  const list = added || (can && !other) ? [openAndroid] : steps[place];
  const oneTap = can && !other && !added;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 32, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 4 }}>
          <Text accessibilityRole="header" style={{ flex: 1, fontFamily: fonts.display, fontSize: 28, lineHeight: 34, color: c.ink }}>{inApp ? t('First, open this page in {browser}', { browser }) : t("Add the app to your phone's screen")}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} onPress={close}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.sand, alignItems: 'center', justifyContent: 'center' }}>
            <CloseIcon color={c.ink} size={18} />
          </Pressable>
        </View>
        {inApp ? <Text style={{ fontFamily: fonts.body, fontSize: 17, lineHeight: 24, color: c.ink }}>{t("You're inside {app} now. The app can't be added from here.", { app: inAppName(ua) ?? t('another app') })}</Text> : null}
        {!phone ? (
          <View style={{ gap: 4, marginBottom: 4 }}>
            <Text style={{ fontFamily: fonts.body, fontSize: 17, lineHeight: 24, color: c.ink }}>{t("You're on a computer now. Do this on your phone: open this address there.")}</Text>
            <Text selectable style={{ fontFamily: fonts.bold, fontSize: 17, lineHeight: 24, color: c.ink }}>{link().replace(/^https?:\/\//, '').replace(/\?.*$/, '')}</Text>
          </View>
        ) : null}
        {oneTap ? (
          <View style={{ gap: 8, marginBottom: 4 }}>
            <Button title={t('Add it now')} onPress={() => void install().then(setAdded).catch(() => undefined)} />
            <Small style={{ fontSize: 15, textAlign: 'center' }}>{t('Your phone will ask once. Say yes.')}</Small>
          </View>
        ) : null}
        {added ? <Text style={{ fontFamily: fonts.bold, fontSize: 18, lineHeight: 25, color: c.ink }}>{t("Done! Look for this icon on your phone's screen.")}</Text> : null}
        {list.map((s, i) => (
          <View key={i} style={{ backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 20, padding: 16, flexDirection: 'row', gap: 14 }}>
            {list.length > 1 ? (
              <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: c.accentInk }}>{i + 1}</Text>
              </View>
            ) : null}
            <View style={{ flex: 1, gap: 10 }}>
              <Text style={{ fontFamily: fonts.body, fontSize: 18, lineHeight: 25, color: c.ink }}>{bold(s.text)}</Text>
              {s.pictures ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{s.pictures.map((x, k) => <View key={k}>{x}</View>)}</View> : null}
              {s.note ? <Small style={{ fontSize: 15, lineHeight: 21 }}>{bold(s.note)}</Small> : null}
            </View>
          </View>
        ))}
        {inApp ? (
          <View style={{ gap: 8, marginTop: 4 }}>
            <Small style={{ fontSize: 15, lineHeight: 21 }}>{t("Didn't work? Copy the link and paste it in {browser}.", { browser })}</Small>
            <Button kind="quiet" title={copied ? t('Copied') : t('Copy link')} onPress={() => void Clipboard.setStringAsync(link()).then(() => setCopied(true)).catch(() => undefined)} />
          </View>
        ) : null}
        <Button kind="quiet" title={t('Close')} onPress={close} style={{ marginTop: 4 }} />
        {!inApp && !added ? (
          <Pressable accessibilityRole="button" onPress={() => { const next = kind === 'iphone' ? 'android' : 'iphone'; setOther(next === phone ? null : next); }} style={{ alignSelf: 'center', minHeight: 40, justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: c.teal }}>{kind === 'iphone' ? t('Steps for Android') : t('Steps for iPhone')}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

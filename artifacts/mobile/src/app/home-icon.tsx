import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { fonts, useTheme } from '@/lib/theme';
import { Button, Small } from '@/components/ui';
import { AppIconTile } from '@/components/app-icon-tile';
import { AddPhoneIcon, AddSquareIcon, CloseIcon, DotsIcon, LinesIcon, ShareIcon } from '@/components/icons';
import { iconOfferDone, phoneKind } from '@/lib/app-icon';
import { useI18n } from '@/lib/i18n';

/**
 * How to put the app icon on the Home Screen (decision 0049): iPhone or Android (picked from the phone, switchable),
 * two steps with a picture of each button, and Close. Opened from the sheet after the first workout or from Profile.
 */
export default function AppIcon() {
  const { c } = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const [kind, setKind] = useState<'iphone' | 'android'>(phoneKind() ?? 'iphone');
  useEffect(() => { void iconOfferDone(); }, []);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const bold = (s: string) => s.split(/\*\*(.+?)\*\*/).map((part, i) => (i % 2 ? <Text key={i} style={{ fontFamily: fonts.bold }}>{part}</Text> : part));
  const chip = (icon: ReactNode, label?: string) => (
    <View style={{ minHeight: 44, minWidth: 44, paddingHorizontal: label ? 14 : 0, borderRadius: 12, backgroundColor: c.sand, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
      {icon}{label ? <Text style={{ fontFamily: fonts.body, fontSize: 15, color: c.ink }}>{label}</Text> : null}
    </View>
  );
  const step = (n: number, body: ReactNode) => (
    <View style={{ backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 20, padding: 18, flexDirection: 'row', gap: 14 }}>
      <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 18, color: c.accentInk }}>{n}</Text>
      </View>
      <View style={{ flex: 1, gap: 12 }}>{body}</View>
    </View>
  );
  const text = (s: string) => <Text style={{ fontFamily: fonts.body, fontSize: 18, lineHeight: 25, color: c.ink }}>{bold(s)}</Text>;
  const tab = (k: 'iphone' | 'android', label: string) => (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: kind === k }} onPress={() => setKind(k)}
      style={{ flex: 1, height: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: kind === k ? c.card : 'transparent' }}>
      <Text style={{ fontFamily: kind === k ? fonts.bold : fonts.medium, fontSize: 16, color: kind === k ? c.ink : c.mute }}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 32, gap: 16, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        <View style={{ alignItems: 'flex-end' }}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} onPress={close}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.sand, alignItems: 'center', justifyContent: 'center' }}>
            <CloseIcon color={c.ink} size={18} />
          </Pressable>
        </View>
        <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 32, lineHeight: 38, color: c.ink }}>{t('Add the app icon')}</Text>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: c.sand, borderRadius: 14, padding: 4, gap: 4 }}>
          {tab('iphone', 'iPhone')}{tab('android', 'Android')}
        </View>

        {kind === 'iphone' ? step(1, <>
          {text(t('In Safari, tap **Share**. Then tap **Add to Home Screen** and **Add**.'))}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {chip(<ShareIcon color={c.ink} size={20} />, t('Share'))}
            {chip(<AddSquareIcon color={c.ink} size={20} />, t('Add to Home Screen'))}
          </View>
          <View style={{ backgroundColor: c.bg, borderRadius: 12, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {chip(<LinesIcon color={c.ink} size={18} />)}
            <Small style={{ flex: 1, fontSize: 15, lineHeight: 21, color: c.ink }}>{t('No Share button? Tap these three lines next to the web address first.')}</Small>
          </View>
        </>) : step(1, <>
          {text(t('In Chrome, tap the **menu** (three dots). Then tap **Add to Home screen** and **Add**.'))}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {chip(<DotsIcon color={c.ink} size={20} />)}
            {chip(<AddPhoneIcon color={c.ink} size={20} />, t('Add to Home screen'))}
          </View>
          <View style={{ backgroundColor: c.bg, borderRadius: 12, padding: 10 }}>
            <Small style={{ fontSize: 15, lineHeight: 21, color: c.ink }}>{bold(t('Some phones say **Install app** instead. Same thing.'))}</Small>
          </View>
        </>)}

        {step(2, <>
          {text(kind === 'iphone'
            ? t("Go to your Home Screen and open **Noskov Fitness**. Sign in once more with the same email: we'll send you a code.")
            : t("Go to your Home screen and open **Noskov Fitness**. Sign in once more with the same email: we'll send you a code."))}
          <AppIconTile size={60} />
        </>)}

        <Button kind="quiet" title={t('Close')} onPress={close} style={{ marginTop: 8 }} />
      </ScrollView>
    </View>
  );
}

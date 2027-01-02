import { useEffect } from 'react';
import { Platform, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { cardAction, useCardShown } from '@/lib/activity';
import { fromIcon, phoneKind } from '@/lib/app-icon';
import { useAuth } from '@/lib/auth';
import { fonts, useTheme } from '@/lib/theme';
import { Button } from '@/components/ui';
import { AppIconTile } from '@/components/app-icon-tile';
import { useI18n } from '@/lib/i18n';

/**
 * The banner on Today: until this person has opened the app, signed in, from the icon. The server knows (me.iconOpened),
 * because on an iPhone the icon keeps its own storage. On a computer it shows too (not to coaches): the steps are for
 * their phone. While it shows, Today holds back its other offers.
 */
export function useIconBanner(): boolean {
  const { me, refresh } = useAuth();
  const show = Platform.OS === 'web' && !fromIcon() && me?.iconOpened === false && (phoneKind() !== null || !me.user.isCoach);
  // Back in the browser after trying the icon: ask again, so the banner goes away by itself.
  useEffect(() => {
    if (!show || typeof document === 'undefined') return;
    const back = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [show, refresh]);
  return show;
}

/** On top of Today in a browser: put the app on your phone's screen (decision 0083). useIconBanner says when. */
export function IconBanner() {
  const { c } = useTheme();
  const { t, lang } = useI18n();
  const router = useRouter();
  useCardShown('app icon', true);
  return (
    <View style={{ backgroundColor: c.accentSoft, borderRadius: 20, padding: 18, gap: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <AppIconTile size={64} label={false} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 22, lineHeight: 27, color: c.accentSoftInk }}>{t("Put the app on your phone's screen")}</Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: c.accentSoftInk }}>{t('Opens with one tap. No link to look for.')}</Text>
        </View>
      </View>
      <Button title={t('Show me how')} onPress={() => { cardAction('app icon', 'open'); router.push(`/home-icon?l=${lang}`); }} />
    </View>
  );
}

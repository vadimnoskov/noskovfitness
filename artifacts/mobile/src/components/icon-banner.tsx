import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { cardAction, useCardShown } from '@/lib/activity';
import { fonts, useTheme } from '@/lib/theme';
import { Button, Small } from '@/components/ui';
import { AppIconTile } from '@/components/app-icon-tile';
import { useIconBanner } from '@/lib/app-icon';
import { useI18n } from '@/lib/i18n';

/** On top of Today in a phone's browser: put the app on your phone's screen, until they've done it (decision 0079). */
export function IconBanner() {
  const { c } = useTheme();
  const { t, lang } = useI18n();
  const router = useRouter();
  const { show, done } = useIconBanner();
  useCardShown('app icon', show);
  if (!show) return null;
  return (
    <View style={{ backgroundColor: c.tealSoft, borderRadius: 20, padding: 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <AppIconTile size={48} label={false} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text accessibilityRole="header" style={{ fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, color: c.tealInk }}>{t("Put the app on your phone's screen")}</Text>
          <Small style={{ color: c.tealInk }}>{t('Opens with one tap. No link to look for.')}</Small>
        </View>
      </View>
      <Button kind="teal" title={t('Show me how')} onPress={() => { cardAction('app icon', 'open'); router.push(`/home-icon?l=${lang}`); }} />
      <Pressable accessibilityRole="button" onPress={() => { cardAction('app icon', 'done'); done(); }} style={{ alignSelf: 'center', minHeight: 36, justifyContent: 'center', paddingHorizontal: 12 }}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: c.tealInk }}>{t("I've already done it")}</Text>
      </Pressable>
    </View>
  );
}

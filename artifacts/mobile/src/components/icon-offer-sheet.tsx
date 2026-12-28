import { Modal, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { cardAction, useCardShown } from '@/lib/activity';
import { fonts, useTheme } from '@/lib/theme';
import { Button, P } from '@/components/ui';
import { AppIconTile } from '@/components/app-icon-tile';
import { useIconOffer } from '@/lib/app-icon';
import { useI18n } from '@/lib/i18n';

/** The sheet on Today after the first logged workout: "Nice work! Want an app icon…?" (decision 0049). */
export function IconOfferSheet() {
  const { c } = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const offer = useIconOffer();
  const show = offer.show;
  useCardShown('app icon', show);
  const notNow = () => { cardAction('app icon', 'not now'); offer.notNow(); };
  const showMe = () => { cardAction('app icon', 'open'); offer.showMe(); };
  if (!show) return null;
  return (
    <Modal transparent animationType="slide" visible onRequestClose={notNow}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel={t('Not now')} onPress={notNow} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)' }} />
        <View style={{ backgroundColor: c.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 24, paddingTop: 14, paddingBottom: 36, gap: 16, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
          <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: c.line, alignSelf: 'center' }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <AppIconTile size={60} label={false} />
            <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 28, color: c.ink }}>{t('Nice work!')}</Text>
          </View>
          <P style={{ fontSize: 18, lineHeight: 26 }}>{t("Want an app icon on your phone's Home Screen? Then your workouts are one tap away.")}</P>
          <Button title={t('Show me how')} onPress={() => { showMe(); router.push('/home-icon'); }} />
          <Button kind="quiet" title={t('Not now')} onPress={notNow} />
        </View>
      </View>
    </Modal>
  );
}

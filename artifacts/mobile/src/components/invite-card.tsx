/** "Invite a friend": training is more fun together, you both get a month free (decision 0039). */
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { fonts, useTheme } from '@/lib/theme';
import { Button } from '@/components/ui';
import { useI18n } from '@/lib/i18n';

export function InviteCard({ onDone }: { onDone?: () => void }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  return (
    <View style={{ backgroundColor: c.accentSoft, borderRadius: 20, padding: 18, gap: 10 }}>
      <Text style={{ fontFamily: fonts.display, fontSize: 22, color: c.accentSoftInk }}>{t('Invite a friend')}</Text>
      <Text style={{ fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: c.accentSoftInk }}>{t('Training is more fun together. You both get a month free.')}</Text>
      <Button title={t('Invite a friend')} onPress={() => { onDone?.(); router.push('/invite'); }} />
      {onDone ? <Button kind="quiet" title={t('Later')} onPress={onDone} /> : null}
    </View>
  );
}

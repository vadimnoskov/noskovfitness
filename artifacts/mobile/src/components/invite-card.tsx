/**
 * "Invite a friend": training is more fun together, you both get a month free (decision 0039). "Also add them to my Pod"
 * (off by default) picks the link that puts the friend in your pod; without it the coach places them (decision 0044).
 */
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { cardAction, useCardShown } from '@/lib/activity';
import { fonts, useTheme } from '@/lib/theme';
import { Button } from '@/components/ui';
import { useI18n } from '@/lib/i18n';

export function InviteCard({ onDone }: { onDone?: () => void }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  // On Profile it is always there; on Today it is a card people can close.
  const card = onDone ? 'invite' : 'invite in profile';
  useCardShown(card, true);
  const [toPod, setToPod] = useState(false);
  return (
    <View style={{ backgroundColor: c.accentSoft, borderRadius: 20, padding: 18, gap: 10 }}>
      <Text style={{ fontFamily: fonts.display, fontSize: 22, color: c.accentSoftInk }}>{t('Invite a friend')}</Text>
      <Text style={{ fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: c.accentSoftInk }}>{t('Training is more fun together. You both get a month free.')}</Text>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: toPod }} onPress={() => setToPod((v) => !v)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 }}>
        <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: c.accentSoftInk, backgroundColor: toPod ? c.accentSoftInk : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {toPod ? <Text style={{ color: c.accentSoft, fontFamily: fonts.bold, fontSize: 15, lineHeight: 18 }}>✓</Text> : null}
        </View>
        <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 16, color: c.accentSoftInk }}>{t('Also add them to my Pod')}</Text>
      </Pressable>
      <Button title={t('Invite a friend')} onPress={() => { cardAction(card, 'open'); onDone?.(); router.push(`/invite?pod=${toPod ? 1 : 0}`); }} />
      {onDone ? <Button kind="quiet" title={t('Later')} onPress={() => { cardAction(card, 'later'); onDone(); }} /> : null}
    </View>
  );
}

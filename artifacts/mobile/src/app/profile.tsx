import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { useAuth } from '@/lib/auth';
import { fonts, useTheme, type NightMode } from '@/lib/theme';
import { Card, H2, Screen, Seg, Small } from '@/components/ui';

/** Profile and settings, laid out like the prototype: who you are, display, program, account. */
export default function Profile() {
  const { me, signOut } = useAuth();
  const { c, mode, setMode } = useTheme();
  const router = useRouter();
  const name = me?.user.name ?? '';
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
        <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: c.tealBtn, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 22, color: '#FFFFFF' }}>{name.slice(0, 1).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 26, color: c.ink }}>{name}</Text>
          <Small>{me?.user.isCoach ? 'Coach' : 'Family and staff'}</Small>
        </View>
      </View>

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
        <H2>Program</H2>
        <View>
          {row('Current program', me?.program.name ?? '')}
          {row('Units', me?.user.units ?? 'lb')}
          {row('History', '', () => router.push('/history'))}
        </View>
      </Card>

      <Card>
        <H2>Account</H2>
        <View>
          {row('Sign out', '', () => { void signOut(); }, true)}
        </View>
      </Card>
      <Small style={{ textAlign: 'center' }}>Noskov Fitness {Constants.expoConfig?.version ?? ''} · family alpha</Small>
    </Screen>
  );
}

import { Pressable, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { useAuth } from '@/lib/auth';
import { fonts, useTheme, type NightMode } from '@/lib/theme';
import { Button, Card, H1, H2, P, Screen, Small } from '@/components/ui';

const MODES: { key: NightMode; label: string; note: string }[] = [
  { key: 'auto', label: 'Evening', note: 'Black background from 7 PM to 6 AM' },
  { key: 'night', label: 'Always night', note: 'Black background all the time' },
  { key: 'day', label: 'Always day', note: 'Light background all the time' },
];

export default function Profile() {
  const { me, signOut } = useAuth();
  const { c, mode, setMode } = useTheme();
  return (
    <Screen>
      <H1>{me?.user.name ?? 'Profile'}</H1>
      {me ? <P mute>Program: {me.program.name}</P> : null}
      <Card>
        <H2>Night colors</H2>
        <View style={{ gap: 8 }}>
          {MODES.map((m) => {
            const on = mode === m.key;
            return (
              <Pressable key={m.key} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setMode(m.key)}
                style={{ borderWidth: 1.5, borderColor: on ? c.teal : c.line, backgroundColor: on ? c.tealSoft : 'transparent', borderRadius: 12, padding: 12 }}>
                <Text style={{ fontFamily: fonts.bold, color: on ? c.tealInk : c.ink, fontSize: 16 }}>{m.label}</Text>
                <Small>{m.note}</Small>
              </Pressable>
            );
          })}
        </View>
      </Card>
      <Card>
        <H2>Programs</H2>
        <P mute>Your program and the others you can follow will show here.</P>
      </Card>
      <Button kind="quiet" title="Sign out" onPress={() => { void signOut(); }} />
      <Small>Noskov Fitness {Constants.expoConfig?.version ?? ''} · family alpha</Small>
    </Screen>
  );
}

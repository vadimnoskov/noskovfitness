import { Tabs } from 'expo-router';
import { Text, type ColorValue } from 'react-native';
import { fonts, useTheme } from '@/lib/theme';

const icon = (glyph: string) => ({ color }: { color: ColorValue }) => <Text style={{ fontSize: 20, color }}>{glyph}</Text>;

/** Four tabs, today first (decision 0013). */
export default function TabsLayout() {
  const { c, dark } = useTheme();
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: dark ? c.accent : c.teal, tabBarInactiveTintColor: c.mute,
      tabBarStyle: { backgroundColor: c.card, borderTopColor: c.line },
      tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 12 },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Today', tabBarIcon: icon('◉') }} />
      <Tabs.Screen name="pod" options={{ title: 'Pod', tabBarIcon: icon('◎') }} />
      <Tabs.Screen name="progress" options={{ title: 'Progress', tabBarIcon: icon('↗') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: icon('○') }} />
    </Tabs>
  );
}

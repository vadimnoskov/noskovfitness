import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, useTheme } from '@/lib/theme';
import { PodIcon, ProfileIcon, ProgressIcon, TodayIcon } from '@/components/icons';

/** Four tabs, today first (decision 0013): Today, Pod, Progress, Profile. */
export default function TabsLayout() {
  const { c, dark } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: dark ? c.accent : c.teal, tabBarInactiveTintColor: c.mute,
      // Room for the icon and the label above the iPhone home indicator (labels were cut off at the default height).
      tabBarStyle: { backgroundColor: c.card, borderTopColor: c.line, height: 60 + insets.bottom, paddingTop: 0, paddingBottom: insets.bottom || 6 },
      tabBarLabelStyle: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 14, flexShrink: 0 },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Today', tabBarIcon: ({ color }) => <TodayIcon color={color} /> }} />
      <Tabs.Screen name="pod" options={{ title: 'Pod', tabBarIcon: ({ color }) => <PodIcon color={color} /> }} />
      <Tabs.Screen name="progress" options={{ title: 'Progress', tabBarIcon: ({ color }) => <ProgressIcon color={color} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ color }) => <ProfileIcon color={color} /> }} />
    </Tabs>
  );
}

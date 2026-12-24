import { Tabs, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, useTheme } from '@/lib/theme';
import { CoachIcon, JournalIcon, PodIcon, ProgressIcon, TodayIcon } from '@/components/icons';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { usePodUnread, usePodUnreadPolling } from '@/lib/pod-unread';

/**
 * Four tabs, today first, as in the prototype: Today, Pod, Progress, Coach. Profile opens from your initial on Today.
 * A coach can add the Food journal for a client, and take the workouts away (decision 0055); everyone else has the four.
 */
export default function TabsLayout() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { me } = useAuth();
  const { t } = useI18n();
  const journal = !!me?.features.journal, workouts = me?.features.workouts !== false;
  const path = usePathname();
  usePodUnreadPolling(!!me, path);
  const { count, coach } = usePodUnread();
  const badge = { backgroundColor: c.accent, color: '#1A1A1A', fontFamily: fonts.bold, fontSize: 11 };
  return (
    <Tabs screenOptions={{
      headerShown: false,
      // The tab you're on turns orange, as in the prototype.
      tabBarActiveTintColor: c.accent, tabBarInactiveTintColor: c.mute,
      // Room for the icon and the label above the iPhone home indicator (labels were cut off at the default height).
      tabBarStyle: { backgroundColor: c.card, borderTopColor: c.line, height: 60 + insets.bottom, paddingTop: 0, paddingBottom: insets.bottom || 6 },
      tabBarLabelStyle: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 14, flexShrink: 0 },
    }}>
      <Tabs.Screen name="index" options={{ ...(workouts ? {} : { href: null }), title: t('Today'), tabBarIcon: ({ color }) => <TodayIcon color={color} /> }} />
      <Tabs.Screen name="journal" options={{ ...(journal ? {} : { href: null }), title: t('Journal'), tabBarIcon: ({ color }) => <JournalIcon color={color} /> }} />
      <Tabs.Screen name="pod" options={{ title: t('Pod'), tabBarBadge: count ? (count > 9 ? '9+' : count) : undefined,
        tabBarBadgeStyle: badge, tabBarIcon: ({ color }) => <PodIcon color={color} /> }} />
      <Tabs.Screen name="progress" options={{ ...(workouts ? {} : { href: null }), title: t('Progress'), tabBarIcon: ({ color }) => <ProgressIcon color={color} /> }} />
      <Tabs.Screen name="coach" options={{ title: t('Coach'), tabBarBadge: coach ? (coach > 9 ? '9+' : coach) : undefined, tabBarBadgeStyle: badge, tabBarIcon: ({ color }) => <CoachIcon color={color} /> }} />
    </Tabs>
  );
}

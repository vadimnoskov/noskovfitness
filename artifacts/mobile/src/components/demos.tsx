import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { AppDemo } from '@workspace/api-zod';
import { fonts, useTheme } from '@/lib/theme';
import { useI18n } from '@/lib/i18n';

/**
 * "See how": Olga's demo clips for this workout's movements, as stills you tap to watch (decision 0024).
 * Shows nothing when the workout has no clips, so a workout never looks broken.
 */
export function DemoStrip({ demos }: { demos: AppDemo[] | undefined }) {
  const { c } = useTheme();
  const router = useRouter();
  const { t } = useI18n();
  if (!demos?.length) return null;
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: c.ink }}>{t('See how')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {demos.map((d) => (
          <Pressable key={d.slug} accessibilityRole="button" accessibilityLabel={t('Watch Olga demo {name}', { name: d.name })}
            onPress={() => router.push({ pathname: '/demo', params: { video: d.video, name: d.name } })} style={{ width: 92, gap: 4 }}>
            <View style={{ width: 92, height: 122, borderRadius: 14, overflow: 'hidden', backgroundColor: c.sand }}>
              <Image source={{ uri: d.poster }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
              <View style={{ position: 'absolute', right: 6, bottom: 6, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontSize: 13, marginLeft: 2 }}>▶</Text>
              </View>
            </View>
            <Text numberOfLines={2} style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 17, color: c.ink }}>{d.name}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

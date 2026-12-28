import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { track } from '@/lib/activity';
import { fonts } from '@/lib/theme';
import { useI18n } from '@/lib/i18n';

/** One of Olga's demo clips, full screen: plays on a silent loop; tap to pause. */
export default function Demo() {
  const { video, name } = useLocalSearchParams<{ video: string; name?: string }>();
  const { t } = useI18n();
  const [paused, setPaused] = useState(false);
  const held = useRef(false);
  const player = useVideoPlayer(video ?? null, (p) => { p.loop = true; p.muted = true; });
  // Start once the clip can play (on the web the video element only exists after the first render).
  useEffect(() => {
    const sub = player.addListener('statusChange', ({ status }) => { if (status === 'readyToPlay' && !held.current) player.play(); });
    player.play();
    return () => sub.remove();
  }, [player]);
  // How long a demo is watched, by movement (decision 0074).
  useEffect(() => {
    const at = Date.now(), movement = name ?? 'Demo';
    track('demo_open', { movement, from: 'workout' });
    return () => track('demo_close', { movement }, Date.now() - at);
  }, [name]);
  const toggle = () => { held.current = !paused; if (paused) player.play(); else player.pause(); setPaused(!paused); };
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <Stack.Screen options={{ title: name ?? 'Demo' }} />
      <Pressable style={{ flex: 1 }} onPress={toggle} accessibilityRole="button" accessibilityLabel={paused ? t('Play') : t('Pause')}>
        <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls={false} playsInline />
        {paused ? (
          <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }} pointerEvents="none">
            <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 18, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, overflow: 'hidden' }}>{t('Paused. Tap to play')}</Text>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

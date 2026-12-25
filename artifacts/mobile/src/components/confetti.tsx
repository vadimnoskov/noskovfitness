/**
 * A quick confetti burst (workout clock: ticking a movement, finishing). Pieces fly out from a point and fall away in
 * about a second. Drawn above everything and ignores touches. `burst` changes to fire again.
 */
import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Platform, View } from 'react-native';

const COLORS = ['#FF6A2B', '#2F5D62', '#F2C14E', '#E94F64', '#4FB3A9', '#FFFFFF'];

export function Confetti({ burst, x, y, big = false }: { burst: number; x: number; y: number; big?: boolean }) {
  const n = big ? 110 : 34; // more pieces than at first: the family missed the small burst (Dec 2026)
  const t = useRef(new Animated.Value(0)).current;
  const pieces = useMemo(() => Array.from({ length: n }, (_, i) => {
    const angle = (Math.PI * 2 * i) / n + Math.random() * 0.6;
    const speed = (big ? 180 : 110) + Math.random() * (big ? 260 : 140);
    return { dx: Math.cos(angle) * speed, dy: Math.sin(angle) * speed - (big ? 120 : 50), color: COLORS[i % COLORS.length]!, size: (big ? 9 : 8) + Math.random() * 7, spin: (Math.random() - 0.5) * 720 };
  }), [burst, n, big]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!burst) return;
    t.setValue(0);
    Animated.timing(t, { toValue: 1, duration: big ? 1700 : 1200, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== 'web' }).start();
  }, [burst, big, t]);
  if (!burst) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: 50 }}>
      {pieces.map((p, i) => (
        <Animated.View key={i} style={{
          position: 'absolute', left: x, top: y, width: p.size, height: p.size * 0.6, borderRadius: 1, backgroundColor: p.color,
          opacity: t.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }),
          transform: [
            { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, p.dx] }) },
            // Out fast, then gravity pulls the pieces down.
            { translateY: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, p.dy * 0.8, p.dy + (big ? 260 : 120)] }) },
            { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin}deg`] }) },
          ],
        }} />
      ))}
    </View>
  );
}

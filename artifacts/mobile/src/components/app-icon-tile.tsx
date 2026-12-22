import { Image, Text, View } from 'react-native';
import { fonts, useTheme } from '@/lib/theme';

/** The real Home Screen icon (the same picture the phone shows), with its name under it. */
export function AppIconTile({ size = 60, label = true }: { size?: number; label?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: 4, width: label ? Math.max(size + 24, 112) : size }}>
      <Image source={require('../../public/apple-touch-icon.png')} accessibilityIgnoresInvertColors
        style={{ width: size, height: size, borderRadius: size * 0.225, borderWidth: 1, borderColor: c.line }} />
      {label ? <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 12, color: c.ink }}>Noskov Fitness</Text> : null}
    </View>
  );
}

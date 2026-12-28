import { useI18n } from '@/lib/i18n';
/** Small building blocks in the brand style: screen, card, headings, buttons, chips, inputs. */
import { useContext, useState, type ReactNode, type Ref } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, Text, TextInput, View, type TextInputProps, type TextStyle, type ViewStyle, type ScrollViewInstance, RefreshControl } from 'react-native';
import { HeaderShownContext } from 'expo-router/react-navigation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tapped } from '@/lib/activity';
import { fonts, useTheme } from '@/lib/theme';

/**
 * A scrolling page. The pull-down spinner shows only when the person pulls: on an iPhone it pushes the whole page down, so
 * the quiet reload on every tab switch must not start it. `busy` = nothing to show yet, a small spinner under the title.
 * `tapsWork`: with the keyboard open, a button works on the first tap (otherwise that tap only closes the keyboard).
 */
export function Screen({ children, busy, onRefresh, scroll, tapsWork }: { children: ReactNode; busy?: boolean; onRefresh?: () => void | Promise<void>; scroll?: Ref<ScrollViewInstance>; tapsWork?: boolean }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  // A page with a header bar already starts below the clock and the battery.
  const top = useContext(HeaderShownContext) ? 0 : insets.top;
  const [pulled, setPulled] = useState(false);
  const pull = async () => { setPulled(true); try { await onRefresh?.(); } finally { setPulled(false); } };
  return (
    <ScrollView ref={scroll} keyboardShouldPersistTaps={tapsWork ? 'handled' : undefined} style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 16, paddingTop: top + 12, paddingBottom: 40, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center' }}
      refreshControl={onRefresh ? <RefreshControl refreshing={pulled} onRefresh={() => void pull()} tintColor={c.mute} /> : undefined}>
      {children}
      {busy && !pulled ? <ActivityIndicator color={c.teal} style={{ marginTop: 24 }} /> : null}
    </ScrollView>
  );
}

export function Card({ children, style, tone }: { children: ReactNode; style?: ViewStyle; tone?: 'teal' | 'accent' }) {
  const { c } = useTheme();
  const bg = tone === 'teal' ? c.tealSoft : tone === 'accent' ? c.accentSoft : c.card;
  return <View style={[{ backgroundColor: bg, borderRadius: 20, padding: 18, gap: 10, borderWidth: 1, borderColor: tone ? 'transparent' : c.line }, style]}>{children}</View>;
}

export function H1({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 32, lineHeight: 38, color: c.ink }}>{children}</Text>;
}
export function H2({ children, style }: { children: ReactNode; style?: TextStyle }) {
  const { c } = useTheme();
  return <Text accessibilityRole="header" style={[{ fontFamily: fonts.bold, fontSize: 18, color: c.ink }, style]}>{children}</Text>;
}
export function P({ children, mute, style, selectable }: { children: ReactNode; mute?: boolean; style?: TextStyle; selectable?: boolean }) {
  const { c } = useTheme();
  return <Text selectable={selectable} style={[{ fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: mute ? c.mute : c.ink }, style]}>{children}</Text>;
}
export function Small({ children, style }: { children: ReactNode; style?: TextStyle }) {
  const { c } = useTheme();
  return <Text style={[{ fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: c.mute }, style]}>{children}</Text>;
}

export function Button({ title, onPress, kind = 'primary', disabled, busy, style }: { title: string; onPress: () => void; kind?: 'primary' | 'quiet' | 'teal'; disabled?: boolean; busy?: boolean; style?: ViewStyle }) {
  const { c } = useTheme();
  const bg = kind === 'primary' ? c.accent : kind === 'teal' ? c.tealBtn : c.sand;
  const fg = kind === 'primary' ? c.accentInk : kind === 'teal' ? '#FFFFFF' : c.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: disabled || busy }} disabled={disabled || busy} onPress={Platform.OS === 'web' ? onPress : () => { tapped(title); onPress(); }}
      style={({ pressed }) => ({ backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1, borderRadius: 14, minHeight: 52, paddingHorizontal: 18, ...style, alignItems: 'center', justifyContent: 'center' })}>
      {busy ? <ActivityIndicator color={fg} /> : <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: fg }}>{title}</Text>}
    </Pressable>
  );
}

export function Chip({ label, tone }: { label: string; tone?: 'teal' | 'accent' }) {
  const { c } = useTheme();
  const bg = tone === 'teal' ? c.tealSoft : tone === 'accent' ? c.accentSoft : c.sand;
  const fg = tone === 'teal' ? c.tealInk : tone === 'accent' ? c.accentSoftInk : c.ink;
  return <Text style={{ alignSelf: 'flex-start', backgroundColor: bg, color: fg, fontFamily: fonts.bold, fontSize: 12, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' }}>{label}</Text>;
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 4, flexGrow: 1, flexBasis: props.multiline ? 'auto' : 90 }}>
      <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: c.mute }}>{label}</Text>
      <TextInput placeholderTextColor={c.mute} accessibilityLabel={label} {...props}
        style={[{ fontFamily: fonts.body, fontSize: 18, color: c.ink, backgroundColor: c.card, borderWidth: 1.5, borderColor: c.line, borderRadius: 12, minHeight: 48, paddingHorizontal: 12 }, props.style]} />
    </View>
  );
}

/** A tappable header that shows or hides what is under it (warm-up, plan, stimulus). */
export function Fold({ title, right, open, onToggle, children }: { title: string; right?: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <Card>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onToggle} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 32 }}>
        <H2>{title}</H2>
        <Text style={{ fontFamily: fonts.medium, color: c.mute }}>{right ? `${right}  ` : ''}{open ? '▲' : '▼'}</Text>
      </Pressable>
      {open ? children : null}
    </Card>
  );
}

export function Loading() {
  const { c } = useTheme();
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}><ActivityIndicator color={c.teal} /></View>;
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return <Card tone="accent"><P>{message}</P>{onRetry ? <Button kind="quiet" title={t('Try again')} onPress={onRetry} /> : null}</Card>;
}

/** A row of choices, one picked (check-in 1–5, night colors). */
export function Seg<T extends string | number>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void; label: string }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 8 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={String(o.value)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={o.label} onPress={() => onChange(o.value)}
            style={{ flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 2, borderColor: on ? c.teal : c.line, backgroundColor: on ? c.tealSoft : c.card, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: on ? c.tealInk : c.ink }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A person's profile picture, or their initial on a colored circle when they have none. */
export function Avatar({ name, photo, size = 36, tone = 'sand' }: { name: string; photo?: string | null; size?: number; tone?: 'sand' | 'teal' }) {
  const { c } = useTheme();
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (photo) return <Image source={{ uri: photo }} accessibilityIgnoresInvertColors style={{ ...round, backgroundColor: c.sand }} />;
  return (
    <View style={{ ...round, backgroundColor: tone === 'teal' ? c.tealBtn : c.sand, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: Math.round(size * 0.4), color: tone === 'teal' ? '#FFFFFF' : c.ink }}>{name.trim().slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

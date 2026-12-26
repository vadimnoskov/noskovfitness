/** The small photos of an entry while it is being written or fixed: shown at once, each with a cross to take it out. */
import { useRef, useState } from 'react';
import { ActivityIndicator, Image, Keyboard, Platform, Pressable, Text, View } from 'react-native';
import { pickPhotos, type PhotoDraft } from '@/lib/pick-photo';
import { fonts, useTheme } from '@/lib/theme';
import { useI18n } from '@/lib/i18n';

export const MAX_PHOTOS = 6;

/** New photos on their way into an entry. `opening`: the camera or library is open, or the phone is still handing the photo over. */
export function usePhotoDrafts() {
  const [photos, setPhotos] = useState<PhotoDraft[]>([]);
  const [opening, setOpening] = useState(false);
  const busy = useRef(false);
  const pick = async (room: number) => {
    if (busy.current) return;
    busy.current = true;
    Keyboard.dismiss();
    // A browser may never say that its picker was closed, so only the phone app shows the waiting box.
    try { const more = await pickPhotos({ max: 1000, compress: 0.7, limit: room, onOpen: () => setOpening(Platform.OS !== 'web') }); setPhotos((now) => [...now, ...more]); }
    finally { busy.current = false; setOpening(false); }
  };
  return {
    photos, opening, pick,
    remove: (p: PhotoDraft) => setPhotos((now) => now.filter((x) => x !== p)),
    clear: () => setPhotos([]),
    /** The small versions, ready to send. */
    ready: async () => (await Promise.all(photos.map((p) => p.small))).map((p) => p.base64),
  };
}

export function PhotoTiles({ items, opening, disabled }: { items: { key: string; uri: string | null; onRemove: () => void }[]; opening: boolean; disabled: boolean }) {
  const { c } = useTheme();
  const { t } = useI18n();
  if (!items.length && !opening) return null;
  const box = { width: 88, height: 88, borderRadius: 12, backgroundColor: c.sand };
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {items.map((p, n) => (
        <View key={p.key}>
          {p.uri ? <Image source={{ uri: p.uri }} accessibilityLabel={t('Photo {n} of {of}', { n: n + 1, of: items.length })} style={box} /> : <View style={box} />}
          <Pressable accessibilityRole="button" accessibilityLabel={t('Remove photo {n}', { n: n + 1 })} disabled={disabled} hitSlop={8} onPress={p.onRemove}
            style={{ position: 'absolute', top: 4, right: 4, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.65)' }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 16, lineHeight: 20, color: '#FFFFFF' }}>×</Text>
          </Pressable>
        </View>
      ))}
      {opening ? <View accessibilityLabel={t('Adding your photo')} style={[box, { alignItems: 'center', justifyContent: 'center' }]}><ActivityIndicator color={c.teal} /></View> : null}
    </View>
  );
}

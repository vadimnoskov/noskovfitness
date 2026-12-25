/** Picks photos from the library and makes them small before they're sent (JPEG, base64). */
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export type PickedPhoto = { uri: string; base64: string };

/**
 * `square`: cut to the middle square (profile pictures), `max` px a side. Otherwise `max` px on the long side.
 * Returns null when the person cancels.
 */
export async function pickPhoto({ square = false, max = 1280, compress = 0.72 }: { square?: boolean; max?: number; compress?: number } = {}): Promise<PickedPhoto | null> {
  // On phones the picker lets them frame the square themselves; the crop below then changes nothing.
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, ...(square ? { allowsEditing: true, aspect: [1, 1] as [number, number] } : {}) });
  if (r.canceled || !r.assets[0]) return null;
  return shrink(r.assets[0], { square, max, compress });
}

/** Several at once, or one after another; at most `limit`. An empty list when the person cancels. */
export async function pickPhotos({ max, compress, limit }: { max: number; compress: number; limit: number }): Promise<PickedPhoto[]> {
  if (limit < 1) return [];
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: limit > 1, selectionLimit: limit, orderedSelection: true });
  const out: PickedPhoto[] = [];
  // One by one: six full-size photos together can be too much for an older phone.
  for (const a of r.canceled ? [] : r.assets.slice(0, limit)) { const p = await shrink(a, { square: false, max, compress }); if (p) out.push(p); }
  return out;
}

async function shrink(a: ImagePicker.ImagePickerAsset, { square, max, compress }: { square: boolean; max: number; compress: number }): Promise<PickedPhoto | null> {
  const ctx = ImageManipulator.manipulate(a.uri);
  let w = a.width, h = a.height;
  if (square && w && h && w !== h) {
    const side = Math.min(w, h);
    ctx.crop({ originX: Math.round((w - side) / 2), originY: Math.round((h - side) / 2), width: side, height: side });
    w = h = side;
  }
  if (Math.max(w, h) > max) ctx.resize(w >= h ? { width: max } : { height: max });
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ compress, format: SaveFormat.JPEG, base64: true });
  return out.base64 ? { uri: out.uri, base64: out.base64 } : null;
}

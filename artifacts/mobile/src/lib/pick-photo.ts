/**
 * Photos from the camera or the library, made small before they're sent (JPEG, base64). On a phone it first asks which of
 * the two; in a browser the phone's own menu does that.
 */
import { ActionSheetIOS, Alert, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { currentLang, translate } from './i18n';

export type PickedPhoto = { uri: string; base64: string };
/** A photo that can be shown already, while its small version for sending is still being made. */
export type PhotoDraft = { uri: string; small: Promise<PickedPhoto> };

const t = (en: string) => translate(currentLang(), en);
/**
 * `Current` takes the photo as it is on the phone. Without it an iPhone first turns every photo into a full-size JPEG,
 * which took 5 to 10 seconds; we make a small JPEG ourselves anyway.
 */
const LIBRARY = { mediaTypes: ['images'] as ImagePicker.MediaType[], quality: 1, preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current };

type Source = 'camera' | 'library';
function askSource(): Promise<Source | null> {
  if (Platform.OS === 'web') return Promise.resolve('library');
  const take = t('Take Photo'), library = t('Photo Library'), cancel = t('Cancel');
  return new Promise((resolve) => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions({ options: [take, library, cancel], cancelButtonIndex: 2 }, (i) => resolve(i === 0 ? 'camera' : i === 1 ? 'library' : null));
    } else {
      Alert.alert(t('Add a photo'), undefined, [{ text: cancel, style: 'cancel', onPress: () => resolve(null) }, { text: library, onPress: () => resolve('library') }, { text: take, onPress: () => resolve('camera') }],
        { cancelable: true, onDismiss: () => resolve(null) });
    }
  });
}

async function open(source: Source, options: ImagePicker.ImagePickerOptions): Promise<ImagePicker.ImagePickerAsset[]> {
  if (source === 'camera') {
    if (!(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error(t("The camera is off for this app. Turn it on in your phone's Settings, under Noskov Fitness."));
    const r = await ImagePicker.launchCameraAsync({ ...options, allowsMultipleSelection: false, quality: 0.9 });
    return r.assets ?? [];
  }
  return (await ImagePicker.launchImageLibraryAsync(options)).assets ?? [];
}

/**
 * `square`: cut to the middle square (profile pictures), `max` px a side. Otherwise `max` px on the long side.
 * Returns null when the person cancels.
 */
export async function pickPhoto({ square = false, max = 1280, compress = 0.72 }: { square?: boolean; max?: number; compress?: number } = {}): Promise<PickedPhoto | null> {
  const source = await askSource();
  if (!source) return null;
  // On phones the picker lets them frame the square themselves; the crop below then changes nothing.
  const [a] = await open(source, { ...LIBRARY, ...(square ? { allowsEditing: true, aspect: [1, 1] as [number, number] } : {}) });
  return a ? shrink(a, { square, max, compress }) : null;
}

/**
 * Several at once, or one after another; at most `limit`. They come back at once, still being made small. `onOpen` is
 * called when the camera or the library opens. An empty list when the person cancels.
 */
export async function pickPhotos({ max, compress, limit, onOpen }: { max: number; compress: number; limit: number; onOpen?: () => void }): Promise<PhotoDraft[]> {
  if (limit < 1) return [];
  const source = await askSource();
  if (!source) return [];
  onOpen?.();
  const assets = await open(source, { ...LIBRARY, allowsMultipleSelection: limit > 1, selectionLimit: limit, orderedSelection: true });
  // One by one: six full-size photos together can be too much for an older phone.
  let before: Promise<unknown> = Promise.resolve();
  return assets.slice(0, limit).map((a) => {
    const small = before.then(() => shrink(a, { square: false, max, compress }));
    before = small.catch(() => undefined);
    return { uri: a.uri, small };
  });
}

async function shrink(a: ImagePicker.ImagePickerAsset, { square, max, compress }: { square: boolean; max: number; compress: number }): Promise<PickedPhoto> {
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
  if (!out.base64) throw new Error(t('That photo could not be read. Remove it and try another one.'));
  return { uri: out.uri, base64: out.base64 };
}

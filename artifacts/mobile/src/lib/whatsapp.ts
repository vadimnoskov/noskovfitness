/** Share a text to WhatsApp (the app on a phone, WhatsApp Web in a browser); the person picks the chat. */
import { Linking, Platform } from 'react-native';

export async function shareToWhatsApp(text: string): Promise<void> {
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  if (Platform.OS === 'web' && typeof window !== 'undefined') { window.open(url, '_blank', 'noopener'); return; }
  await Linking.openURL(url);
}

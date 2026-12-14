/** The sign-in token lives in the phone's secure storage (Keychain); on the web build, in the browser's storage. */
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const KEY = 'nf.token';
export async function loadToken(): Promise<string | null> {
  if (Platform.OS === 'web') return typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);
  return SecureStore.getItemAsync(KEY);
}
export async function saveToken(token: string | null): Promise<void> {
  if (Platform.OS === 'web') { if (typeof localStorage !== 'undefined') { if (token) localStorage.setItem(KEY, token); else localStorage.removeItem(KEY); } return; }
  if (token) await SecureStore.setItemAsync(KEY, token); else await SecureStore.deleteItemAsync(KEY);
}

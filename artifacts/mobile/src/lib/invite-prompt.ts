/**
 * The "Invite a friend" card that shows once right after someone joins (decision 0039): set when a new member signs up
 * with an invite link, cleared when they open the invite or tap Later.
 */
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'nf.invitePrompt';
export const markJustJoined = () => AsyncStorage.setItem(KEY, '1');

export function useInvitePrompt(): [boolean, () => void] {
  const [show, setShow] = useState(false);
  useEffect(() => { AsyncStorage.getItem(KEY).then((v) => setShow(v === '1')).catch(() => undefined); }, []);
  const dismiss = () => { setShow(false); void AsyncStorage.removeItem(KEY); };
  return [show, dismiss];
}

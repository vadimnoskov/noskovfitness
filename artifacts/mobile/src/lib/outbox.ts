/**
 * Results waiting to be sent. A result is saved here first, with its own id (clientId), then sent; if the phone is
 * offline it stays here and is sent again later. The server returns the first save for a repeated clientId, so
 * sending twice never makes a duplicate.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AppLogResultOutput, LogResultInput } from '@workspace/api-zod';
import { api, ApiError } from './api';

const KEY = 'nf.outbox';
export type Pending = LogResultInput & { clientId: string; title: string; queuedAt: string };

export function newClientId(): string {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let s = 'r_';
  for (let i = 0; i < 22; i++) s += abc[Math.floor(Math.random() * abc.length)];
  return s;
}

export async function pending(): Promise<Pending[]> {
  try { return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]') as Pending[]; } catch { return []; }
}
async function write(list: Pending[]) { await AsyncStorage.setItem(KEY, JSON.stringify(list)); }

/** Save a result: queued first, then sent. Returns the server's answer, or 'queued' when offline. */
export async function submit(item: Pending): Promise<AppLogResultOutput | 'queued'> {
  await write([...(await pending()).filter((p) => p.clientId !== item.clientId), item]);
  try {
    const { title: _t, queuedAt: _q, ...input } = item;
    const out = await api.logResult(input);
    await write((await pending()).filter((p) => p.clientId !== item.clientId));
    return out;
  } catch (e) {
    // Offline or the server is unreachable: keep it for later. A real refusal (bad score, not allowed): drop it and say why.
    if (e instanceof ApiError && e.status > 0 && e.status < 500) { await write((await pending()).filter((p) => p.clientId !== item.clientId)); throw e; }
    return 'queued';
  }
}

/** Send everything still waiting (on app start and when Today opens). Returns how many went through. */
export async function flush(): Promise<number> {
  let sent = 0;
  for (const item of await pending()) {
    try {
      const { title: _t, queuedAt: _q, ...input } = item;
      await api.logResult(input);
      sent++;
      await write((await pending()).filter((p) => p.clientId !== item.clientId));
    } catch (e) {
      if (e instanceof ApiError && e.status > 0 && e.status < 500) await write((await pending()).filter((p) => p.clientId !== item.clientId));
      else break;
    }
  }
  return sent;
}

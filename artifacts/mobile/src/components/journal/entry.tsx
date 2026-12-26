/** One entry in the Food journal: what they wrote, what was understood, at most one question, and a short reply. */
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, TextInput, View } from 'react-native';
import type { AppJournalEntry, AppJournalEntryChange, JournalNumbers } from '@workspace/api-zod';
import { api } from '@/lib/api';
import { cached, forget, remember } from '@/lib/live';
import { fonts, useTheme } from '@/lib/theme';
import { useI18n } from '@/lib/i18n';
import { Button, Card, ErrorNote, P, Small } from '@/components/ui';
import { MAX_PHOTOS, PhotoTiles, usePhotoDrafts } from '@/components/journal/photos';

export function Link({ title, onPress, tone }: { title: string; onPress: () => void; tone?: 'mute' | 'danger' }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: 40, justifyContent: 'center', paddingRight: 14 }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: tone === 'danger' ? c.danger : tone === 'mute' ? c.mute : c.teal }}>{title}</Text>
    </Pressable>
  );
}

export function TextBox({ value, onChange, placeholder, label, autoFocus, lines = 2 }: { value: string; onChange: (v: string) => void; placeholder?: string; label: string; autoFocus?: boolean; lines?: number }) {
  const { c } = useTheme();
  return (
    <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={c.mute} accessibilityLabel={label} multiline maxLength={2000} autoFocus={autoFocus}
      style={{ fontFamily: fonts.body, fontSize: 17, lineHeight: 24, color: c.ink, backgroundColor: c.bg, borderWidth: 1.5, borderColor: c.line, borderRadius: 12, minHeight: 28 + 24 * lines, paddingHorizontal: 12, paddingVertical: 12, textAlignVertical: 'top' }} />
  );
}

/** "About 20–25 g protein, 4–6 g fiber": always a range, because it is an estimate. */
export function useNumbersLine() {
  const { t } = useI18n();
  return (n: JournalNumbers | null): string | null => {
    if (!n) return null;
    const r = (x: { low: number; high: number }) => (x.low === x.high ? `${x.low}` : `${x.low}–${x.high}`);
    const parts = [n.protein ? t('{n} g protein', { n: r(n.protein) }) : null, n.fiber ? t('{n} g fiber', { n: r(n.fiber) }) : null, n.kcal ? t('{n} calories', { n: r(n.kcal) }) : null].filter(Boolean);
    return parts.length ? t('About {numbers}', { numbers: parts.join(', ') }) : null;
  };
}

const photoKey = (id: string, n: number) => `journal-photo:${id}:${n}`;

/** "Fix it": the words, and the photos to take out or add. */
function Fix({ e, onSave, onClose }: { e: AppJournalEntry; onSave: (i: { text: string; keepPhotos?: number[]; addPhotos?: string[] }) => Promise<void>; onClose: () => void }) {
  const { t } = useI18n();
  const [text, setText] = useState(e.body);
  const [keep, setKeep] = useState(() => Array.from({ length: e.photos }, (_, n) => n));
  const drafts = usePhotoDrafts();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const count = keep.length + drafts.photos.length;
  const save = async () => {
    setBusy(true); setError(null);
    try {
      const add = await drafts.ready(), touched = add.length > 0 || keep.length < e.photos;
      await onSave({ text, ...(touched ? { keepPhotos: keep, addPhotos: add } : {}) });
    } catch (x) { setError((x as Error).message); setBusy(false); }
  };
  return (
    <View style={{ gap: 8 }}>
      <PhotoTiles opening={drafts.opening} disabled={busy} items={[
        ...keep.map((n) => ({ key: `k${n}`, uri: cached<string>(photoKey(e.id, n)) ?? null, onRemove: () => setKeep((now) => now.filter((x) => x !== n)) })),
        ...drafts.photos.map((p) => ({ key: p.uri, uri: p.uri, onRemove: () => drafts.remove(p) }))]} />
      <TextBox value={text} onChange={setText} label={t('What you had')} autoFocus={!e.photos} />
      <Button title={count ? t('Add a photo') : t('Photo')} kind="quiet" disabled={busy || drafts.opening || count >= MAX_PHOTOS} onPress={() => { setError(null); drafts.pick(MAX_PHOTOS - count).catch((x: Error) => setError(x.message)); }} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title={t('Save')} style={{ flex: 1 }} busy={busy} disabled={drafts.opening || (!text.trim() && !count)} onPress={() => void save()} />
        <Button title={t('Cancel')} kind="quiet" style={{ flex: 1 }} disabled={busy} onPress={onClose} />
      </View>
      {error ? <ErrorNote message={error} /> : null}
    </View>
  );
}

function Photo({ id, n, of }: { id: string; n: number; of: number }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const key = photoKey(id, n);
  const [uri, setUri] = useState<string | null>(() => cached<string>(key) ?? null);
  useEffect(() => { if (!uri) api.journalPhoto(id, n).then((r) => setUri(remember(key, r.photo))).catch(() => undefined); }, [id, n, key, uri]);
  // One is wide; several stand in twos, and an odd last one is wide again.
  const wide = of === 1 || (of % 2 === 1 && n === of - 1);
  const box = { flexGrow: 1, flexBasis: wide ? ('100%' as const) : ('40%' as const), height: of === 1 ? 190 : 130, borderRadius: 14, backgroundColor: c.sand };
  return uri ? <Image source={{ uri }} accessibilityLabel={of === 1 ? t('Your photo') : t('Photo {n} of {of}', { n: n + 1, of })} resizeMode="cover" style={box} /> : <View style={box} />;
}

export function EntryCard({ e, coach, thinking, onChange, onRetry }: { e: AppJournalEntry; coach: string; thinking: boolean; onChange: (input: AppJournalEntryChange) => Promise<void>; onRetry: () => void }) {
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const line = useNumbersLine()(e.numbers);
  const [answer, setAnswer] = useState('');
  const [editing, setEditing] = useState(false);
  // Goes up when the photos were changed, so the pictures are drawn anew.
  const [photoSet, setPhotoSet] = useState(0);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const act = async (i: Omit<AppJournalEntryChange, 'id'>) => {
    setBusy(true);
    try { await onChange({ id: e.id, ...i }); setAnswer(''); setRemoving(false); } catch { /* the screen shows it */ } finally { setBusy(false); }
  };
  const fix = async ({ text, keepPhotos, addPhotos }: { text: string; keepPhotos?: number[]; addPhotos?: string[] }) => {
    await onChange({ id: e.id, action: 'edit', text, ...(keepPhotos ? { keepPhotos, addPhotos } : {}) });
    if (keepPhotos) {
      const now = [...keepPhotos.map((n) => cached<string>(photoKey(e.id, n))), ...(addPhotos ?? []).map((p) => `data:image/jpeg;base64,${p}`)];
      for (let n = 0; n < MAX_PHOTOS; n++) { const uri = now[n]; if (uri) remember(photoKey(e.id, n), uri); else forget(photoKey(e.id, n)); }
      setPhotoSet((v) => v + 1);
    }
    setEditing(false);
  };
  const asks = !!e.question && e.answer === null;
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
        <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: 17, color: c.ink }}>{e.title ?? (e.photos && !e.body ? t('Photo') : '')}</Text>
        <Small>{new Date(e.at).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })}</Small>
      </View>
      {e.photos && !editing ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{Array.from({ length: e.photos }, (_, n) => <Photo key={`${photoSet}-${n}`} id={e.id} n={n} of={e.photos} />)}</View> : null}
      {editing ? <Fix e={e} onSave={fix} onClose={() => setEditing(false)} /> : e.body && e.body !== e.title ? <P selectable>{e.body}</P> : null}
      {thinking ? (
        <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><ActivityIndicator color={c.teal} /><Small>{t('Saved. Reading it...')}</Small></View>
      ) : null}
      {!thinking && e.foods.length ? <Small style={{ fontSize: 14, lineHeight: 20 }}>{t('Understood: {foods}', { foods: e.foods.join('; ') })}</Small> : null}
      {line ? <Small style={{ fontSize: 14 }}>{line}</Small> : null}
      {!thinking && e.reply ? (
        <View accessibilityRole={e.support ? 'alert' : undefined} style={{ backgroundColor: e.support ? c.accentSoft : c.tealSoft, borderRadius: 14, padding: 12, gap: 6 }}>
          <Text selectable style={{ fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: e.support ? c.accentSoftInk : c.tealInk }}>{e.reply}</Text>
          {e.support ? null : (
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {([[1, '👍', t('Helpful')], [-1, '👎', t('Not helpful')]] as const).map(([v, icon, label]) => (
                <Pressable key={v} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: e.rating === v }} onPress={() => void act({ action: 'rate', rating: e.rating === v ? 0 : v })}
                  style={{ minWidth: 44, minHeight: 36, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: e.rating === v ? c.card : 'transparent', opacity: e.rating === null || e.rating === v ? 1 : 0.45 }}>
                  <Text style={{ fontSize: 17 }}>{icon}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      ) : null}
      {!thinking && asks ? (
        <View style={{ gap: 8 }}>
          <P>{e.question}</P>
          <TextBox value={answer} onChange={setAnswer} label={t('Your answer')} placeholder={t('A few words is fine')} lines={1} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title={t('Answer')} kind="teal" style={{ flex: 1 }} disabled={!answer.trim()} busy={busy} onPress={() => void act({ action: 'answer', text: answer })} />
            <Button title={t('Skip')} kind="quiet" style={{ flex: 1 }} onPress={() => void act({ action: 'skip' })} />
          </View>
        </View>
      ) : null}
      {e.question && e.answer ? <Small style={{ fontSize: 14 }}>{e.question} {e.answer}</Small> : null}
      {!thinking && e.status === 'failed' ? (
        <View><Small>{t("It's saved and {coach} can read it. The Companion couldn't answer this time.", { coach })}</Small><Link title={t('Try again')} onPress={onRetry} /></View>
      ) : null}
      {e.coachNote ? (
        <View style={{ borderLeftWidth: 3, borderLeftColor: c.accent, paddingLeft: 12, gap: 2 }}>
          <Small style={{ fontFamily: fonts.bold }}>{coach}</Small><P>{e.coachNote}</P>
        </View>
      ) : null}
      {!editing ? (
        <View style={{ flexDirection: 'row' }}>
          {removing ? (<><Link title={t('Delete it')} tone="danger" onPress={() => void act({ action: 'delete' })} /><Link title={t('Keep it')} tone="mute" onPress={() => setRemoving(false)} /></>)
            : (<><Link title={e.foods.length ? t('Fix it') : t('Edit')} onPress={() => setEditing(true)} /><Link title={t('Delete')} tone="mute" onPress={() => setRemoving(true)} /></>)}
        </View>
      ) : null}
    </Card>
  );
}

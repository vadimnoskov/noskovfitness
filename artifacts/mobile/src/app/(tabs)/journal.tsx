import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import type { AppJournal, AppJournalEntry, AppJournalEntryChange, AppJournalNote } from '@workspace/api-zod';
import { api, localDate } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { cached, remember, useLive } from '@/lib/live';
import { newClientId } from '@/lib/outbox';
import { fonts, useTheme } from '@/lib/theme';
import { Avatar, Button, Card, ErrorNote, H2, P, Screen, Seg, Small } from '@/components/ui';
import { EntryCard, Link, TextBox, useNumbersLine } from '@/components/journal/entry';
import { MAX_PHOTOS, PhotoTiles, usePhotoDrafts } from '@/components/journal/photos';
import { BalanceCard } from '@/components/journal/balance';
import { AgeQuestion, GroupStart, GroupState, WeekCard, useReaders } from '@/components/journal/group';
import { Check, JournalStart, timeZone } from '@/components/journal/start';

/**
 * Food journal (decision 0055), only for clients whose coach switched it on. Write a line or add a photo; it is saved
 * at once, and the Companion reads it a moment later. No calories, no targets, no streaks.
 */
export default function JournalTab() {
  const { me } = useAuth();
  if (me && !me.features.journal) return <Redirect href="/" />;
  return <Journal />;
}

function Journal() {
  const { me } = useAuth();
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const router = useRouter();
  const readers = useReaders();
  const today = localDate();
  const [date, setDate] = useState(today);
  const [lastToday, setLastToday] = useState(today);
  // Left open overnight: move from yesterday to the new day by itself.
  useEffect(() => { if (today !== lastToday) { setLastToday(today); if (date === lastToday) setDate(today); } }, [today, lastToday, date]);
  const [data, setData] = useState<AppJournal | null>(() => cached<AppJournal>(`journal:${today}`) ?? null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [thinking, setThinking] = useState<string[]>([]);
  const shown = useRef(date);
  shown.current = date;
  const keep = useCallback((j: AppJournal) => { remember(`journal:${j.date}`, j); if (j.date === shown.current) setData(j); }, []);
  const opened = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    try { const first = !opened.current; opened.current = true; keep(await api.journal(date, first)); setError(null); }
    catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }, [date, keep]);
  useLive(load);

  // Entries still to be read (just saved, or left behind when the app was closed): ask once each, then show the answer.
  const asked = useRef(new Set<string>());
  const think = useCallback(async (id: string) => {
    if (asked.current.has(id)) return;
    asked.current.add(id);
    setThinking((x) => [...x, id]);
    try {
      // Corrected while it was being read: the second round reads the new words.
      for (let i = 0; i < 3 && (await api.journalThink(id)).status === 'pending'; i++) { /* again */ }
    } catch { /* it is saved; the server tries again later */ } finally {
      asked.current.delete(id);
      setThinking((x) => x.filter((y) => y !== id));
      await load();
    }
  }, [load]);
  const tried = useRef(new Set<string>());
  useEffect(() => {
    if (data?.quiet) return;
    for (const e of data?.entries ?? []) {
      const key = `${e.id}:${e.body}:${e.answer ?? ''}`;
      if (e.status === 'pending' && !tried.current.has(key)) { tried.current.add(key); void think(e.id); }
    }
  }, [data, think]);

  const run = async (f: () => Promise<AppJournal>) => { setError(null); Keyboard.dismiss(); try { keep(await f()); } catch (e) { setError((e as Error).message); throw e; } };
  const change = async (i: AppJournalEntryChange) => {
    setError(null); Keyboard.dismiss();
    try {
      // Corrected, maybe only in its photos: read it again even when the words are the same.
      if (i.action === 'edit') for (const key of tried.current) if (key.startsWith(`${i.id}:`)) tried.current.delete(key);
      await api.journalChange(i); await load();
    } catch (e) { setError((e as Error).message); throw e; }
  };
  // After saving, go along to the new entry. For a moment longer too, because the cards above it can still change height.
  const scroll = useRef<ScrollViewInstance>(null);
  const landed = useRef<{ id: string; until: number } | null>(null);
  const follow = (id: string, y: number) => { if (landed.current?.id === id && Date.now() < landed.current.until) scroll.current?.scrollTo({ y: Math.max(0, y - 70), animated: true }); };
  const line = useNumbersLine()(data?.day ?? null);
  const name = me?.user.name ?? '';
  // The strip stays on the last seven days while you look around in it, with the newest counts.
  const week = cached<AppJournal>(`journal:${today}`)?.days ?? data?.days ?? [];
  const days = week.some((d) => d.date === date) ? week.map((d) => data?.days.find((x) => x.date === d.date) ?? d) : data?.days ?? [];
  const go = (d: string) => { setDate(d); setData(cached<AppJournal>(`journal:${d}`) ?? null); };

  return (
    <Screen busy={loading && !cached(`journal:${date}`)} onRefresh={load} scroll={scroll} tapsWork>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Small style={{ fontSize: 14 }}>{new Date(`${date}T12:00:00`).toLocaleDateString(locale, { weekday: 'long', month: 'long', day: 'numeric' })}</Small>
          <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 28, lineHeight: 34, color: c.ink }}>{t('Food')}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Profile and settings')} onPress={() => router.push('/profile')} style={{ borderRadius: 22 }}>
          <Avatar name={name} photo={me?.user.photo} size={44} tone="teal" />
        </Pressable>
      </View>
      {error ? <ErrorNote message={error} onRetry={() => void load()} /> : null}

      {data?.state === 'start' && data.kept ? (
        <Card tone="teal"><H2>{t('What you wrote is still here')}</H2>
          <P>{data.test ? t('Your journal is now read by {readers}. After you agree below, they can also read what you wrote before.', { readers: readers(data.test.readers) }) : t('Your journal now goes to {coach}. After you agree below, {coach} can also read what you wrote before.', { coach: data.coachName })}</P></Card>
      ) : null}
      {data?.test && data.state === 'start' && data.test.askAge ? <AgeQuestion onlyAge={data.test.onlyAge} onDone={keep} /> : data?.test && data.state === 'start' ? <GroupStart coach={data.coachName} test={data.test} onDone={keep} /> : data?.test && data.state !== 'on' ? <GroupState data={data} onChange={keep} /> : null}
      {data?.state === 'start' && !data.test ? <JournalStart coach={data.coachName} again={data.agreedBefore} date={today} onDone={keep} /> : null}
      {data?.state === 'waiting' && !data.test ? (
        <Card tone="teal"><H2>{t('{coach} will talk with you first', { coach: data.coachName })}</H2>
          <P>{t('Thank you for answering honestly. {coach} looks at your answers and gets in touch before you start.', { coach: data.coachName })}</P></Card>
      ) : null}

      {data?.state === 'on' ? (
        <>
          <Days days={days} date={date} today={today} onPick={go} />
          {data.week && date === today ? <WeekCard key={data.week.id} w={data.week} coach={data.coachName} onAnswer={(a) => run(() => api.journalWeek({ date, id: data.week!.id, ...a }))} /> : null}
          {data.assistantOff ? <Card tone="teal"><P>{t('The assistant is switched off for now. You can keep writing, and everything is saved. If you want to talk about it, write to {coach}.', { coach: data.coachName })}</P></Card>
            : data.quiet ? <Card tone="teal"><P>{t('Keep writing whenever you like. {coach} reads it and answers you here; the automatic replies are resting for now.', { coach: data.coachName })}</P></Card> : null}
          {data.notes.map((n) => <CoachNote key={n.id} n={n} group={!!data.test} coach={data.coachName} onAnswer={(a) => run(() => api.journalNote({ date, id: n.id, ...a }))} />)}
          <Composer key={date} date={date} usual={data.usual} onSaved={(e) => { landed.current = { id: e.id, until: Date.now() + 1500 }; setData((d) => (d && !d.entries.some((x) => x.id === e.id) ? { ...d, entries: [...d.entries, e] } : d)); void load(); }} />
          {data.entries.some((e) => e.kind === 'entry') ? <Everything key={`e${date}`} data={data} today={date === today} onSave={(w) => run(() => api.journalWrap({ clientId: newClientId(), date, ...w }))} /> : null}
          {data.balance && date === today ? <BalanceCard b={data.balance} coach={data.coachName} own={!!data.test} onOpen={() => router.push('/balance')} /> : null}
          {[...data.entries].filter((e) => e.kind === 'entry').reverse().map((e) => (
            <View key={e.id} onLayout={(l) => follow(e.id, l.nativeEvent.layout.y)}>
              <EntryCard e={e} coach={data.coachName} thinking={thinking.includes(e.id)} onChange={change} onRetry={() => void think(e.id)} />
            </View>
          ))}
          {!data.entries.length ? <Small style={{ textAlign: 'center' }}>{date === today ? t('Nothing written today yet. One line is enough.') : t('Nothing written on this day.')}</Small> : null}
          {line ? <Card><H2>{t('The day so far')}</H2><P>{line}</P><Small>{t("An estimate from what you wrote, so it's a range.")}</Small></Card> : null}
          <Wrap key={`w${date}`} data={data} thinking={thinking} onSave={(w) => run(() => api.journalWrap({ clientId: newClientId(), date, ...w }))} />
          {data.weight.on ? <Weight key={`k${date}`} data={data} onSave={(value) => run(() => api.journalWeight({ date, value }))} /> : null}
          <View style={{ alignItems: 'center' }}><Link title={t('Food settings')} tone="mute" onPress={() => router.push('/journal-settings')} />
            <Small style={{ textAlign: 'center' }}>{data.test ? t('Read by {readers}. Replies are written by AI and can be wrong. Not medical advice.', { readers: readers(data.test.readers) }) : t('Only {coach} can read this. Replies are written by AI and can be wrong. Not medical advice.', { coach: data.coachName })}</Small></View>
        </>
      ) : null}
    </Screen>
  );
}

/** The last seven days; a dot where something was written. No streak, nothing to lose. */
function Days({ days, date, today, onPick }: { days: AppJournal['days']; date: string; today: string; onPick: (d: string) => void }) {
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const last = days.at(-1)?.date ?? date;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {days.map((d) => {
          const on = d.date === date, day = new Date(`${d.date}T12:00:00`);
          return (
            <Pressable key={d.date} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={day.toLocaleDateString(locale, { weekday: 'long', month: 'long', day: 'numeric' })} onPress={() => onPick(d.date)}
              style={{ flex: 1, minHeight: 58, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: on ? c.tealBtn : c.card, borderWidth: 1, borderColor: on ? c.tealBtn : c.line }}>
              <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: on ? '#FFFFFF' : c.mute }}>{day.toLocaleDateString(locale, { weekday: 'short' })}</Text>
              <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: on ? '#FFFFFF' : c.ink }}>{day.getDate()}</Text>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: d.entries ? (on ? '#FFFFFF' : c.teal) : 'transparent' }} />
            </Pressable>
          );
        })}
      </View>
      {last !== today ? <Link title={t('Back to today')} onPress={() => onPick(today)} /> : null}
    </View>
  );
}

function Composer({ date, usual, onSaved }: { date: string; usual: AppJournal['usual']; onSaved: (e: AppJournalEntry) => void }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const [text, setText] = useState('');
  const drafts = usePhotoDrafts(), { photos } = drafts;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The same id until it is saved, so a second tap after a lost connection can't save it twice.
  const id = useRef(newClientId());
  const began = useRef<number | null>(null);
  const start = () => { began.current ??= Date.now(); };
  const save = async (usualId?: string) => {
    if (busy) return;
    setBusy(true); setError(null); Keyboard.dismiss();
    try {
      const small = usualId ? [] : await drafts.ready();
      const e = await api.journalAdd({ clientId: usualId ? newClientId() : id.current, date, body: usualId ? '' : text.trim(), timeZone: timeZone(),
        ...(usualId ? { usualId } : { ...(small.length ? { photos: small } : {}), ...(began.current ? { seconds: (Date.now() - began.current) / 1000 } : {}) }) });
      if (!usualId) { setText(''); drafts.clear(); id.current = newClientId(); began.current = null; }
      onSaved(e);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const pick = async () => {
    start(); setError(null);
    try { await drafts.pick(MAX_PHOTOS - photos.length); } catch (e) { setError((e as Error).message); }
  };
  return (
    <Card>
      <H2>{t('What did you have?')}</H2>
      <TextBox value={text} onChange={(v) => { start(); setText(v); }} label={t('What did you have?')} placeholder={t('For example: two eggs, toast with butter, coffee')} />
      <PhotoTiles opening={drafts.opening} disabled={busy} items={photos.map((p) => ({ key: p.uri, uri: p.uri, onRemove: () => drafts.remove(p) }))} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title={photos.length ? t('Add a photo') : t('Photo')} kind="quiet" style={{ flex: 1 }} disabled={busy || drafts.opening || photos.length >= MAX_PHOTOS} onPress={() => void pick()} />
        <Button title={t('Save')} style={{ flex: 1 }} busy={busy} disabled={drafts.opening || (!text.trim() && !photos.length)} onPress={() => void save()} />
      </View>
      <Small>{photos.length ? t('Up to {n} photos of the same meal go into one entry.', { n: MAX_PHOTOS }) : t('Or tap the microphone on your keyboard and say it. A photo of the label works for packaged food.')}</Small>
      {usual.length ? (
        <View style={{ gap: 6 }}>
          <Small>{t('Your usual, one tap')}</Small>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {usual.map((u) => (
              <Pressable key={u.id} accessibilityRole="button" disabled={busy} onPress={() => void save(u.id)} style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', backgroundColor: c.sand }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: c.ink }}>+ {u.name}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      {error ? <ErrorNote message={error} /> : null}
    </Card>
  );
}

function CoachNote({ n, coach, group, onAnswer }: { n: AppJournalNote; coach: string; group: boolean; onAnswer: (a: { reply?: 'yes' | 'no'; outcome?: 'helped' | 'same' | 'not_tried' }) => Promise<void> }) {
  const { t } = useI18n();
  const say = (a: Parameters<typeof onAnswer>[0]) => { void onAnswer(a).catch(() => undefined); };
  return (
    <Card tone="accent">
      <Small>{n.kind === 'try' ? (group && n.reply === 'yes' ? t('You are trying this') : t('Something to try, from {coach}', { coach })) : n.kind === 'agreed' ? t('What you and {coach} agreed', { coach }) : t('From {coach}', { coach })}</Small>
      <P selectable>{n.body}</P>
      {n.kind === 'try' && n.reply === null ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title={t("I'll try it")} kind="teal" style={{ flex: 1 }} onPress={() => say({ reply: 'yes' })} />
          <Button title={t('Not for me')} kind="quiet" style={{ flex: 1 }} onPress={() => say({ reply: 'no' })} />
        </View>
      ) : null}
      {n.askOutcome ? (
        <View style={{ gap: 8 }}>
          <P>{t('How did it go?')}</P>
          <Seg<string> label={t('How did it go?')} value={null} onChange={(v) => say({ outcome: v as 'helped' })}
            options={[{ value: 'helped', label: t('It helped') }, { value: 'same', label: t('No change') }, { value: 'not_tried', label: t("Didn't try") }]} />
        </View>
      ) : null}
      {n.kind !== 'try' && n.reply === null ? <Link title={t('Got it')} onPress={() => say({ reply: 'yes' })} /> : null}
    </Card>
  );
}

/** One tap that closes the day. The colors of the balance grow right then. */
function Everything({ data, today, onSave }: { data: AppJournal; today: boolean; onSave: (w: WrapForm) => Promise<void> }) {
  const { t } = useI18n();
  const was = data.entries.find((e) => e.kind === 'wrap');
  const [next, setNext] = useState<boolean | null>(null);
  const tap = async (complete: boolean) => {
    if (next !== null) return;
    setNext(complete);
    try { await onSave({ wrap: was?.wrap ?? { hunger: null, energy: null, stress: null }, body: was?.body ?? '', complete }); } catch { /* shown above */ } finally { setNext(null); }
  };
  const on = next ?? was?.complete ?? false;
  return (
    <Card>
      <Check on={on} onChange={(v) => void tap(v)} label={today ? t("That's everything I ate today") : t("That's everything I ate that day")} />
      {data.balance && data.balance.state !== 'resting' ? <Small>{on ? t('Counted. It adds color to your balance.') : t('One tap in the evening adds color to your balance.')}</Small> : null}
    </Card>
  );
}

type WrapForm = { wrap: { hunger: number | null; energy: number | null; stress: number | null }; body: string; complete: boolean };
/** The evening wrap-up: three taps and, if they want, a few words. */
function Wrap({ data, thinking, onSave }: { data: AppJournal; thinking: string[]; onSave: (w: WrapForm) => Promise<void> }) {
  const { t } = useI18n();
  const was = data.entries.find((e) => e.kind === 'wrap');
  const said = !!was && (!!was.body || Object.values(was.wrap ?? {}).some((v) => v !== null));
  const [open, setOpen] = useState(false);
  const [w, setW] = useState<WrapForm['wrap']>(was?.wrap ?? { hunger: null, energy: null, stress: null });
  const [body, setBody] = useState(was?.body ?? '');
  const [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); try { await onSave({ wrap: w, body, complete: was?.complete ?? false }); setOpen(false); } catch { /* shown above */ } finally { setBusy(false); } };
  const levels = [{ value: 1, label: t('Low') }, { value: 2, label: t('Medium') }, { value: 3, label: t('High') }];
  return (
    <Card>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ minHeight: 40, justifyContent: 'center' }}>
        <H2>{t('How was the day?')}</H2>
        <Small style={{ fontSize: 14 }}>{said ? t('Saved. Tap to change it.') : t('In the evening: three taps')}</Small>
      </Pressable>
      {was?.reply && !thinking.includes(was.id) ? <P>{was.reply}</P> : null}
      {open ? (
        <>
          {([['hunger', 'Hunger'], ['energy', 'Energy'], ['stress', 'Stress']] as const).map(([k, label]) => (
            <View key={k} style={{ gap: 6 }}><Small style={{ fontSize: 14 }}>{t(label)}</Small><Seg label={t(label)} value={w[k]} options={levels} onChange={(v) => setW({ ...w, [k]: v })} /></View>
          ))}
          <TextBox value={body} onChange={setBody} label={t('Anything else?')} placeholder={t('Anything else? Sleep, a hard moment, a good one')} />
          <Button title={t('Save the day')} busy={busy} disabled={!body.trim() && !was && w.hunger === null && w.energy === null && w.stress === null} onPress={() => void save()} />
        </>
      ) : null}
    </Card>
  );
}

function Weight({ data, onSave }: { data: AppJournal; onSave: (value: number | null) => Promise<void> }) {
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const w = data.weight;
  const [text, setText] = useState(w.value === null ? '' : String(w.value));
  const [busy, setBusy] = useState(false);
  const value = Number(text.replace(',', '.'));
  const ok = text.trim() !== '' && Number.isFinite(value) && value > 0;
  const save = async (v: number | null) => { setBusy(true); try { await onSave(v); if (v === null) setText(''); } catch { /* shown above */ } finally { setBusy(false); } };
  const same = w.value !== null && value === w.value;
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}><H2>{t('Weight')}</H2></View>
        <TextInput value={text} onChangeText={setText} keyboardType="decimal-pad" inputMode="decimal" maxLength={6} accessibilityLabel={t('Weight in {unit}', { unit: w.unit })} 
          style={{ width: 92, textAlign: 'right', fontFamily: fonts.bold, fontSize: 18, color: c.ink, backgroundColor: c.bg, borderWidth: 1.5, borderColor: c.line, borderRadius: 12, minHeight: 48, paddingHorizontal: 12 }} />
        <Text style={{ fontFamily: fonts.medium, fontSize: 16, color: c.mute }}>{w.unit}</Text>
        <Button title={t('Save')} kind="quiet" busy={busy} disabled={!ok || same} onPress={() => void save(value)} />
      </View>
      {w.value === null && w.lastDate ? <Small>{t('Last time: {value} {unit}, {date}.', { value: w.lastValue ?? '', unit: w.unit, date: new Date(`${w.lastDate}T12:00:00`).toLocaleDateString(locale, { month: 'short', day: 'numeric' }) })}</Small> : null}
      {w.change !== null && w.changeDays !== null ? <Small style={{ fontSize: 14 }}>{Math.abs(w.change) < 0.5 ? t('Steady over the last {days} days.', { days: w.changeDays }) : t('Trend over the last {days} days: {change} {unit}.', { days: w.changeDays, change: `${w.change > 0 ? '+' : '−'}${Math.abs(w.change)}`, unit: w.unit })}</Small>
        : !w.lastDate && !data.balance ? <Small>{t('Only if you want to. One morning means little, the trend shows after about two weeks.')}</Small> : null}
      {data.balance && data.balance.state !== 'resting' ? <Small>{t('Each weigh-in adds color to your balance. Three or more mornings a week is great.')}</Small> : null}
      {w.value !== null ? <Link title={t('Remove this weight')} tone="mute" onPress={() => void save(null)} /> : null}
    </Card>
  );
}

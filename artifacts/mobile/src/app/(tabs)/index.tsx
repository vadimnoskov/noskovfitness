import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useLive, cached, forgetLike, remember } from '@/lib/live';
import { useInvitePrompt } from '@/lib/invite-prompt';
import { LastNameCard } from '@/components/name-card';
import { InviteCard } from '@/components/invite-card';
import { IconBanner, useIconBanner } from '@/components/icon-banner';
import { KeepGoingCard } from '@/components/keep-going-card';
import { FoodOfferCard } from '@/components/journal/group';
import { ChallengeCard, WeekDoneCard } from '@/components/challenge';
import { useScreenOn } from '@/lib/keep-awake';
import type { AppPlanned, AppToday } from '@workspace/api-zod';
import { trackOnce } from '@/lib/activity';
import { api, dateWithYear, localDate } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { flush, pending } from '@/lib/outbox';
import { setLogTarget, takeSavedOn } from '@/lib/log-target';
import { fonts, useTheme } from '@/lib/theme';
import { Avatar, Button, Card, Chip, ErrorNote, Fold, H2, P, Screen, Seg, Small } from '@/components/ui';
import { DemoStrip } from '@/components/demos';
import { useI18n } from '@/lib/i18n';

const noon = (date: string) => new Date(`${date}T12:00:00`);
/** The date n days later, as YYYY-MM-DD (local). */
const addDays = (date: string, n: number) => { const d = noon(date); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** Whole days from one date to another. */
const daysFrom = (a: string, b: string) => Math.round((noon(b).getTime() - noon(a).getTime()) / 86400000);
/** How far ahead the week strip goes when the program has no limit of its own: this week and the next two. */
const WEEKS_AHEAD = 2;
const longDate = (date: string, locale: string) => noon(date).toLocaleDateString(locale, { weekday: 'long', month: 'long', day: 'numeric' });
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

/**
 * Today, laid out like the prototype (layout A): date and greeting, the week, the check-in, then the workout card with
 * its chips and a "Let's go" button that opens the workout clock. The family's full view keeps the warm-up, skill work,
 * their version, the stimulus, the plan and earlier results, folded so the workout stays on top.
 */
/** "How do you feel today?" is off for now (Vadim, 2026-12-17: nobody taps it, and Today needs the room). The planner uses the
 * answers only for people whose answers predicted their results, so with none it plans as before. Set true to bring it back. */
const ASK_CHECK_IN = false;

export default function TodayTab() {
  const { me } = useAuth();
  // A client whose workouts are off lands on what they do have (decision 0055).
  if (me?.features.workouts === false) return <Redirect href={me.features.journal ? '/journal' : '/pod'} />;
  return <Today />;
}

function Today() {
  const { me } = useAuth();
  const { t, tp, locale } = useI18n();
  const { c } = useTheme();
  const router = useRouter();
  const today = localDate();
  const [date, setDate] = useState(today);
  const [data, setData] = useState<AppToday | null>(() => cached<AppToday>(`today:${today}`) ?? null);
  // Left open overnight: move from yesterday to the new day by itself.
  const [lastToday, setLastToday] = useState(today);
  useEffect(() => { if (today !== lastToday) { setLastToday(today); if (date === lastToday) setDate(today); } }, [today, lastToday, date]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [waiting, setWaiting] = useState(0);
  const [invitePrompt, dismissInvite] = useInvitePrompt();
  // One ask at a time: the invite and Food cards wait until the app was opened from the icon (decision 0083).
  const askIcon = useIconBanner();
  // After saving a result, open the day it was saved on: a workout done today shows on today (decision 0078).
  useFocusEffect(useCallback(() => { const d = takeSavedOn(); if (d) setDate(d); }, []));
  // The challenge (decision 0039): on a rest day during the challenge, today offers the next challenge workout. A day with
  // its own workout keeps it, and stays a rest day once that workout was done on another day (decision 0078).
  const ch = data?.challenge ?? null;
  const live = !!ch && ch.status === 'on' && date === today && data?.date === date;
  const [fetchedNext, setNextW] = useState<AppPlanned | null>(null);
  const offerNext = live && !ch?.week.some((d) => d.date === today) && !data?.workouts.length && !data?.results.length;
  const nextW = offerNext ? fetchedNext : null;
  const nextKey = offerNext && ch?.next ? `${ch.next.date}|${ch.next.dayId}` : '';
  useEffect(() => {
    if (!nextKey || !ch?.next || !data) { setNextW(null); return; }
    const n = ch.next;
    if (n.date === data.date) { setNextW(data.workouts.find((w) => w.dayId === n.dayId) ?? null); return; }
    let gone = false;
    api.today(n.date).then((d) => { if (!gone) setNextW(d.workouts.find((w) => w.dayId === n.dayId) ?? null); }).catch(() => { if (!gone) setNextW(null); });
    return () => { gone = true; };
  }, [nextKey, data]);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      if (await flush()) forgetLike('today:');
      setWaiting((await pending()).length);
      setData(remember(`today:${date}`, await api.today(date)));
    } catch (e) { setError((e as Error).message); setWaiting((await pending()).length); }
    finally { setLoading(false); }
  }, [date]);
  useLive(load);
  useEffect(() => { setData((d) => cached<AppToday>(`today:${date}`) ?? (d && d.week.some((w) => w.date === date) ? { ...d, workouts: [], results: [], checkIn: null, date } : null)); }, [date]);

  const checkIn = async (n: number) => {
    if (!me || !data) return;
    const next = data.checkIn === n ? 0 : n;
    setData({ ...data, checkIn: next || null });
    await api.checkIn(me.user.id, date, next).catch(() => undefined);
  };

  // Indoor: the "Can't run outside?" version, chosen on the card.
  const target = (w: AppPlanned, indoor: boolean) => {
    if (!me) return null;
    const v = indoor && w.indoor ? w.indoor : null;
    return {
      athleteId: me.user.id, date: today, workoutId: w.workoutId, dayId: w.dayId, title: v?.title ?? w.title, lines: v?.lines ?? w.lines, log: v?.log ?? w.log, units: me.user.units, female: me.user.sex === 'female', ...(w.previous[0] ? { last: w.previous[0] } : {}),
      countdownMin: v ? (v.log.scoreType === 'rounds-reps' ? w.summary.countdownMin : null) : w.summary.countdownMin, demos: v?.demos ?? w.demos, ...(v ? { indoor: true } : {}),
    };
  };
  const name = me?.user.name.split(' ')[0] ?? '';

  return (
    <Screen busy={loading && !cached(`today:${date}`)} onRefresh={load}>
      {askIcon ? <IconBanner /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Small style={{ fontSize: 14 }}>{longDate(date, locale)}</Small>
          <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 28, lineHeight: 34, color: c.ink }}>{t(greeting())}, {name}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Profile and settings')} onPress={() => router.push('/profile')}
          style={{ borderRadius: 22 }}>
          <Avatar name={name} photo={me?.user.photo} size={44} tone="teal" />
        </Pressable>
      </View>

      {invitePrompt && !askIcon && !me?.user.isCoach ? <InviteCard onDone={dismissInvite} /> : null}

      {date === today ? <KeepGoingCard /> : null}
      {date === today ? <LastNameCard /> : null}
      {date === today && !askIcon && me?.features.foodOffer === 'card' ? <FoodOfferCard /> : null}

      {me?.pausedUntil && date === today ? (
        <Card tone="teal">
          <H2>{t("You're on a pause")}</H2>
          <P>{t("Until {date}. Rest, recover, and come back when you're ready. The workouts are still here if you feel like moving.", { date: longDate(me.pausedUntil, locale) })}</P>
          <Button kind="teal" title={t("I'm back")} onPress={() => router.push('/pause')} />
        </Card>
      ) : null}
      {data ? <Week week={data.week} date={date} today={today} through={data.plannedThrough ?? null} limit={data.visibleThrough ?? null} onPick={setDate} /> : null}
      {date !== today ? <Pressable accessibilityRole="button" onPress={() => setDate(today)}><Small style={{ color: c.teal, fontFamily: fonts.bold }}>{t('Back to today')}</Small></Pressable> : null}

      {waiting ? <Card tone="accent"><P>{t("Saved on this phone: {results}. They'll be sent when you're back online.", { results: tp(waiting, 'result', 'results') })}</P></Card> : null}
      {error ? <ErrorNote message={error} onRetry={load} /> : null}

      {ASK_CHECK_IN && data && date === today ? (
        <Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <H2>{t('How do you feel today?')}</H2>
            <Small>{t('1 rough, 5 great')}</Small>
          </View>
          <Seg label={t('How do you feel today, 1 rough to 5 great')} value={data.checkIn} onChange={checkIn}
            options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))} />
        </Card>
      ) : null}

      {ch && date === today && ch.status !== 'over' ? <ChallengeCard ch={ch} /> : null}
      {live && ch?.weekDone ? <WeekDoneCard ch={ch} /> : null}

      {data && data.date === date ? (
        <>
          {data.workouts.length && date === today ? <KeepAwake /> : null}
          {data.workouts.length === 0 && !loading && !nextW && !(offerNext && ch?.weekDone) ? (
            data.visibleThrough && date > data.visibleThrough ? (
              <Card>
                <Text style={{ fontFamily: fonts.display, fontSize: 22, color: c.ink }}>{t('Not open yet')}</Text>
                <P>{t('You can see this day from {date}.', { date: longDate(addDays(today, daysFrom(data.visibleThrough, date)), locale) })}</P>
              </Card>
            ) : date > today && (!data.plannedThrough || date > data.plannedThrough) ? (
              <Card>
                <Text style={{ fontFamily: fonts.display, fontSize: 22, color: c.ink }}>{t('Not planned yet')}</Text>
                <P>{t("This day's workout isn't written yet. Check back later.")}</P>
              </Card>
            ) : (
              <Card>
                <Text style={{ fontFamily: fonts.display, fontSize: 22, color: c.ink }}>{t('Rest day')}</Text>
                <P>{t('Walk, stretch, sleep. If you missed a day this week, you can do it today instead.')}</P>
              </Card>
            )
          ) : null}
          {nextW ? <Small style={{ fontFamily: fonts.bold, color: c.teal }}>{nextW.dayId && ch?.next?.slot === 'sunday' ? t("Next challenge workout: Sunday's") : t('Next challenge workout')}</Small> : null}
          {(nextW ? [nextW] : data.workouts).map((w) => {
            const done = data.results.filter((r) => r.workoutId === w.workoutId && (r.dayId === w.dayId || !data.workouts.some((x) => x.dayId === r.dayId && x.workoutId === r.workoutId)));
            return <Planned key={w.dayId} w={w} indoorFirst={!!me?.noRunning} when={date < today ? 'past' : date > today ? 'future' : 'today'}
              done={done}
              onStart={(indoor) => { const t = target(w, indoor); if (t) { setLogTarget(t); router.push('/session'); } }}
              onLog={(indoor) => { const t = target(w, indoor); if (t) { setLogTarget({ ...t, ...(date < today ? { askDate: date } : {}) }); router.push('/log'); } }}
              onEdit={(r) => {
                const t = r.edit ? target(w, r.edit.indoor) : null;
                if (t && r.edit) { setLogTarget({ ...t, date: r.date, edit: { ...r.edit, resultId: r.id, rx: r.rx, completed: r.completed } }); router.push('/log'); }
              }}
              onOpen={() => router.push(`/workout/${w.workoutId}${done.length ? '' : `?day=${w.dayId}`}`)} simpleStimulus={data.details?.stimulus === 'simple'} />;
          })}

          {data.results.filter((r) => !data.workouts.some((w) => w.workoutId === r.workoutId)).map((r) => (
            <Card key={r.id}><H2>{r.title}</H2><P>{r.score}{r.rx ? ' Rx' : ` ${t('scaled')}`}</P></Card>
          ))}

          {data.note ? (
            <Card tone="accent">
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Avatar name={data.note.author.name} photo={data.note.author.photo} size={36} tone="teal" />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: c.accentSoftInk }}>{t('A note from {name}', { name: data.note.author.name.split(' ')[0]! })}</Text>
                  <Small style={{ color: c.accentSoftInk }}>{t('For this week')}</Small>
                </View>
              </View>
              <Text selectable style={{ fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: c.ink }}>{data.note.body}</Text>
            </Card>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button kind="quiet" title={t('History')} style={{ flex: 1 }} onPress={() => router.push('/history')} />
          </View>
        </>
      ) : null}
    </Screen>
  );
}

/** Monday to Sunday: tap a day to see it. A check means you logged that day; "rest" means nothing is planned. */
function Week({ week, date, today, through, limit, onPick }: { week: AppToday['week']; date: string; today: string; through: string | null; limit: string | null; onPick: (d: string) => void }) {
  const { c } = useTheme();
  const { t, locale } = useI18n();
  // ‹ › step a week back or ahead (the same weekday), up to the program's limit, or WEEKS_AHEAD weeks after this one.
  const first = week[0]?.date ?? date;
  const lastAllowed = limit ?? addDays(today, 7 * WEEKS_AHEAD + 6 - ((noon(today).getDay() + 6) % 7));
  const canNext = addDays(first, 7) <= lastAllowed;
  // Days after the last planned one aren't rest, they aren't written yet: no "rest" mark.
  const unwritten = (d: string) => d > today && (!through || d > through);
  const arrow = (label: string, glyph: string, enabled: boolean, go: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !enabled }} disabled={!enabled} onPress={go}
      style={{ width: 26, minHeight: 58, alignItems: 'center', justifyContent: 'center', opacity: enabled ? 1 : 0.25 }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 22, color: c.teal }}>{glyph}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center', marginHorizontal: -6 }}>
      {arrow(t('Previous week'), '‹', true, () => onPick(addDays(date, -7)))}
      {week.map((d) => {
        const on = d.date === date;
        const isToday = d.date === today;
        const day = noon(d.date);
        const mark = d.done ? '✓' : d.planned === 0 && !unwritten(d.date) ? t('rest') : isToday ? t('today') : ' ';
        const fg = on ? '#FFFFFF' : c.ink;
        return (
          <Pressable key={d.date} accessibilityRole="button" accessibilityState={{ selected: on }}
            accessibilityLabel={`${day.toLocaleDateString(locale, { weekday: 'long', month: 'short', day: 'numeric' })}${d.done ? `, ${t('done')}` : d.planned === 0 && !unwritten(d.date) ? `, ${t('rest day')}` : ''}`}
            onPress={() => onPick(d.date)}
            style={{ flex: 1, minHeight: 58, borderRadius: 14, paddingVertical: 6, alignItems: 'center', justifyContent: 'center', gap: 1,
              backgroundColor: on ? c.tealBtn : c.card, borderWidth: isToday && !on ? 2 : 1, borderColor: isToday && !on ? c.accent : c.line }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 11, color: on ? '#FFFFFF' : c.mute }}>{day.toLocaleDateString(locale, { weekday: 'short' }).replace('.', '').slice(0, 3)}</Text>
            <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: fg }}>{day.getDate()}</Text>
            <Text style={{ fontFamily: fonts.bold, fontSize: 10, color: on ? '#FFFFFF' : d.done ? c.teal : c.mute }}>{mark}</Text>
          </Pressable>
        );
      })}
      {arrow(t('Next week'), '›', canNext, () => onPick(addDays(date, 7) > lastAllowed ? lastAllowed : addDays(date, 7)))}
    </View>
  );
}

function Box({ children, tone }: { children: ReactNode; tone: 'teal' | 'sand' | 'accent' }) {
  const { c } = useTheme();
  const bg = tone === 'teal' ? c.tealSoft : tone === 'accent' ? c.accentSoft : c.sand;
  return <View style={{ backgroundColor: bg, borderRadius: 14, padding: 12, gap: 4 }}>{children}</View>;
}

function Planned({ w, done, when, onStart, onLog, onEdit, onOpen, indoorFirst, simpleStimulus }: { simpleStimulus?: boolean; indoorFirst: boolean; w: AppPlanned; done: AppToday['results']; when: 'past' | 'today' | 'future'; onStart: (indoor: boolean) => void; onLog: (indoor: boolean) => void; onEdit: (r: AppToday['results'][number]) => void; onOpen: () => void }) {
  const { c } = useTheme();
  const { t, tp } = useI18n();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  // "Can't run outside? Do this instead": shows the indoor version and logs it as that.
  // Opens on the indoor version for people who said they can't run (first-run answers).
  const [indoor, setIndoor] = useState(indoorFirst);
  const v = indoor && w.indoor ? w.indoor : null;
  useEffect(() => { trackOnce('workout_seen', { workout: w.workoutId, day: when }); }, [w.workoutId, when]);
  const toggle = (k: string) => setOpen((o) => ({ ...o, [k]: !o[k] }));
  const s = w.stimulus;
  const sm = w.summary;
  const tealText = { color: c.tealInk };
  const lines = v ? v.lines : w.asWritten ? w.asWritten.split('\n').filter((l) => l.trim()) : w.lines;
  return (
    <View style={{ gap: 10 }}>
      {w.warmUp.text.trim() ? (
        <Fold title={t('Warm-up')} right={t('about {n} min', { n: w.warmUp.minutes })} open={!!open.w} onToggle={() => toggle('w')}>
          <WarmUpText text={w.warmUp.text} />
        </Fold>
      ) : null}
      {w.weaknessWork ? (
        <Fold title={w.weaknessWork.title} right={t('in the warm-up')} open={!!open.k} onToggle={() => toggle('k')}>
          <P mute>{t('Why: {why}.', { why: w.weaknessWork.why })}</P>
          {w.weaknessWork.lines.map((l, i) => <P key={i}>• {l}</P>)}
        </Fold>
      ) : null}

      <Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {sm.effort ? <Chip label={sm.effort} tone="accent" /> : null}
          {sm.minutes ? <Chip label={t('About {n} min total', { n: sm.minutes })} tone="teal" /> : null}
          <Chip label={sm.equipment.join(', ')} />
          {w.status === 'proposed' ? <Chip label={t('Not approved yet')} tone="accent" /> : null}
        </View>
        <Pressable onPress={onOpen} accessibilityRole="link" accessibilityHint={t("Opens the workout's page with all your results")}>
          <Text style={{ fontFamily: fonts.display, fontSize: 22, lineHeight: 28, color: c.ink }}>{v?.title ?? w.title}</Text>
        </Pressable>
        <View style={{ gap: 4 }}>
          {lines.map((l, i) => <Text key={i} selectable style={{ fontFamily: i === 0 ? fonts.medium : fonts.body, fontSize: 17, lineHeight: 24, color: c.ink }}>{l}</Text>)}
        </View>
        {w.indoor ? (
          <Pressable accessibilityRole="button" accessibilityState={{ selected: indoor }} onPress={() => setIndoor((x) => !x)}
            style={{ alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderColor: indoor ? c.teal : c.line, backgroundColor: indoor ? c.tealSoft : 'transparent' }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: indoor ? c.tealInk : c.teal }}>{indoor ? t('Back to the run') : t("Can't run outside? Do this instead")}</Text>
          </Pressable>
        ) : null}
        <DemoStrip demos={v?.demos ?? w.demos} />

        {v ? (
          <Box tone="teal">
            <Text style={{ fontFamily: fonts.bold, fontSize: 15, ...tealText }}>{t('Indoor version')}</Text>
            {v.changes.map((t, i) => <Text key={i} style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 21, ...tealText }}>• {t}</Text>)}
          </Box>
        ) : null}
        {w.changes.length || w.suggestions.length ? (
          <Box tone="teal">
            <Text style={{ fontFamily: fonts.bold, fontSize: 15, ...tealText }}>{t('Your version')}</Text>
            {w.changes.map((t, i) => <Text key={i} style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 21, ...tealText }}>• {t}</Text>)}
            {w.suggestions.map((t, i) => <Text key={`s${i}`} style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 20, ...tealText }}>• {t}</Text>)}
          </Box>
        ) : null}
        {s ? (
          <Box tone="sand">
            <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: c.ink }}>{t('Stimulus')}</Text>
            <Text style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: c.ink }}>
              {s.intent}{!simpleStimulus && s.window ? ` ${t('Aim to finish in about {min}–{max} min.', s.window)}` : ''}{!simpleStimulus && s.rounds ? ` ${t('About {min}–{max} rounds.', s.rounds)}` : ''}
            </Text>
          </Box>
        ) : null}

        {w.tips.length || s?.checkpoints.length || s?.scaleIf ? (
          <Inner title={t('Plan for today')} right={t('coach notes')} open={!!open.p} onToggle={() => toggle('p')}>
            {w.tips.map((t, i) => <P key={i}>• {t}</P>)}
            {s?.checkpoints.length ? <P>{t('Checkpoints: {list}.', { list: s.checkpoints.join(', ') })}</P> : null}
            {s?.scaleIf ? <P mute>{t('Scale {when}.', { when: s.scaleIf })}</P> : null}
          </Inner>
        ) : null}
        {w.previousCount ? (
          <Inner title={t('Earlier results')} right={tp(w.previousCount, 'time', 'times')} open={!!open.e} onToggle={() => toggle('e')}>
            {w.previous.map((r) => <P key={r.id}>{dateWithYear(r.date)}: {r.score}{r.rx ? ' Rx' : ` ${t('scaled')}`}</P>)}
            {w.best ? <Small>{t('Best: {score} ({date})', { score: w.best.score, date: dateWithYear(w.best.date) })}</Small> : null}
          </Inner>
        ) : null}

        {done.length ? (
          <Box tone="teal">
            {done.map((r) => (
              <View key={r.id} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: 16, ...tealText }}>{t('Done: {score}', { score: r.score })}{r.rx ? ' Rx' : ` ${t('scaled')}`}</Text>
                {r.edit ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={t('Edit this result')} onPress={() => onEdit(r)}
                    style={({ pressed }) => ({ minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: c.teal, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: c.teal }}>{t('Edit')}</Text>
                  </Pressable>
                ) : null}
              </View>
              {r.notes ? <Text selectable style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 20, ...tealText }}>{r.notes}</Text> : null}
              </View>
            ))}
            <Text style={{ fontFamily: fonts.body, fontSize: 14, ...tealText }}>{t('Nice work.')}</Text>
          </Box>
        ) : (
          <>
            <Button title={t("Let's go")} onPress={() => onStart(indoor)} />
            <Pressable accessibilityRole="button" onPress={() => onLog(indoor)} style={{ alignSelf: 'center', minHeight: 36, justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: c.teal }}>{t('Already done? Log your result')}</Text>
            </Pressable>
          </>
        )}
      </Card>
    </View>
  );
}

/** A fold inside the workout card (plan, earlier results), on the page color. */
function Inner({ title, right, open, onToggle, children }: { title: string; right?: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ backgroundColor: c.bg, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, gap: 6 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onToggle} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 32 }}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: c.ink }}>{title}</Text>
        <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: c.mute }}>{right ? `${right}  ` : ''}{open ? '▲' : '▼'}</Text>
      </Pressable>
      {open ? children : null}
    </View>
  );
}

/** The screen stays on while today's workout is open, so the workout stays visible (decision 0016). */
function KeepAwake() { useScreenOn(); return null; }

/** Warm-up text: heading lines, "- " items, plain paragraphs. */
function WarmUpText({ text }: { text: string }) {
  return (
    <>
      {text.split('\n').filter((l) => l.trim()).map((l, i) => l.startsWith('- ')
        ? <P key={i}>• {l.slice(2)}</P>
        : /^[A-ZА-ЯЁ][^.:]{0,40}$/.test(l.trim()) ? <H2 key={i} style={{ fontSize: 16, marginTop: 6 }}>{l}</H2> : <P key={i} mute>{l}</P>)}
    </>
  );
}

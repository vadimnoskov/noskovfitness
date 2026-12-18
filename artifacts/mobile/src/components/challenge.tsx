/**
 * The January challenge (decisions 0039, 0041): the card on Today (X of 12, Sunday-first weeks of dots, a countdown
 * before it starts), the board in Pod (everyone's count, highest first) and the count after logging.
 */
import { Image, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { AppChallenge, AppChallengeBoard, AppChallengeLogged } from '@workspace/api-zod';
import { fonts, useTheme } from '@/lib/theme';
import { Avatar, Card, H2, P, Small } from '@/components/ui';
import { useI18n } from '@/lib/i18n';

const day = (d: string, locale: string, opts: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00`).toLocaleDateString(locale, opts);

function Bar({ value, goal, height = 10 }: { value: number; goal: number; height?: number }) {
  const { c } = useTheme();
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: c.sand, overflow: 'hidden' }}>
      <View style={{ width: `${Math.min(100, (value / Math.max(1, goal)) * 100)}%`, height, borderRadius: height / 2, backgroundColor: c.accent }} />
    </View>
  );
}

/** Today: the challenge at a glance. */
export function ChallengeCard({ ch }: { ch: AppChallenge }) {
  const { c } = useTheme();
  const { t, tp, locale } = useI18n();
  const router = useRouter();
  const startDay = day(ch.start, locale, { weekday: 'long', month: 'long', day: 'numeric' });
  const inner = (<>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <Text style={{ fontFamily: fonts.display, fontSize: 20, color: c.ink, flexShrink: 1 }}>{t(ch.name)}</Text>
        <Text style={{ fontFamily: fonts.bold, fontSize: 18, color: c.ink }}>{t('{n} of {goal}', { n: ch.count, goal: ch.goal })}</Text>
      </View>
      {ch.status === 'upcoming' ? (
        <P>{ch.startsInDays ? t('Starts {date}, in {days}.', { date: startDay, days: tp(ch.startsInDays, 'day', 'days') }) : t('Starts {date}.', { date: startDay })} {t('{perWeek} workouts a week, any days.', { perWeek: ch.perWeek })}</P>
      ) : null}
      <Bar value={ch.count} goal={ch.goal} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {ch.weeks.map((w, i) => (
          <View key={w.start} style={{ flex: 1, gap: 4, alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {Array.from({ length: ch.perWeek }, (_, k) => (
                <View key={k} style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: k < w.done ? c.accent : 'transparent', borderWidth: 1.5, borderColor: k < w.done ? c.accent : c.line }} />
              ))}
            </View>
            <Small style={{ fontSize: 12 }}>{t('Week {n}', { n: i + 1 })}</Small>
          </View>
        ))}
      </View>
      {ch.finished ? <P style={{ fontFamily: fonts.bold }}>{t('All {goal} done! Olga has a gift for you.', { goal: ch.goal })}</P>
        : ch.reward ? <Small>{t(ch.reward)}</Small> : <Small>{t('Finish all {goal} and get a gift from Olga.', { goal: ch.goal })}</Small>}
      {ch.status !== 'upcoming' ? (
        <Pressable accessibilityRole="button" onPress={() => router.push('/(tabs)/pod')}><Small style={{ color: c.teal, fontFamily: fonts.bold }}>{t('See everyone on the board')}</Small></Pressable>
      ) : null}
</>);
  // The coach's optional challenge photo: a strip across the top, so the count and dots below stay easy to read (decision 0042).
  if (ch.photo) return (
    <Card style={{ borderWidth: 1.5, borderColor: c.accent, padding: 0, gap: 0, overflow: 'hidden' }}>
      <Image source={{ uri: ch.photo }} style={{ width: '100%', height: 120 }} resizeMode="cover" accessibilityIgnoresInvertColors />
      <View style={{ padding: 18, gap: 10 }}>{inner}</View>
    </Card>
  );
  return (
    <Card style={{ borderWidth: 1.5, borderColor: c.accent }}>{inner}    </Card>
  );
}

/** A training day can have parts (a test and its part B): one line per day and slot. */
const groupDays = (week: AppChallenge['week']) => {
  const out: { key: string; workoutId: string; title: string }[] = [];
  for (const d of week) {
    const key = `${d.date}|${d.slot}`;
    const g = out.find((x) => x.key === key);
    if (g) g.title += ` + ${d.title}`; else out.push({ key, workoutId: d.workoutId, title: d.title });
  }
  return out;
};

/** Today, after this week's goal: extras don't add to the count. */
export function WeekDoneCard({ ch }: { ch: AppChallenge }) {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <Card tone="teal">
      <H2>{t('Done for the week! Want an extra workout?')}</H2>
      <P>{t('Extras are a bonus: the count stays at {perWeek} a week. Next challenge workout on Sunday.', { perWeek: ch.perWeek })}</P>
      {ch.week.length ? (
        <View style={{ gap: 6 }}>
          {groupDays(ch.week).map((g) => (
            <Pressable key={g.key} accessibilityRole="button" onPress={() => router.push(`/workout/${g.workoutId}`)}>
              <P style={{ fontFamily: fonts.bold }}>↻ {t('Repeat: {title}', { title: g.title })}</P>
            </Pressable>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

/** Pod: everyone's count, highest first, and the group total. */
export function ChallengeBoard({ b }: { b: AppChallengeBoard }) {
  const { c } = useTheme();
  const { t, tp } = useI18n();
  const ch = b.challenge;
  if (!ch) return null;
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <H2>{t(ch.name)}</H2>
        <Small>{t('Together: {n}', { n: tp(b.total, 'workout', 'workouts') })}</Small>
      </View>
      <View style={{ gap: 10 }}>
        {b.board.map((r) => (
          <View key={r.athleteId} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Avatar name={r.name} photo={r.photo} size={32} tone={r.me ? 'teal' : 'sand'} />
            <View style={{ flex: 1, gap: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontFamily: r.me ? fonts.bold : fonts.medium, fontSize: 15, color: c.ink }}>{r.me ? t('{name} (you)', { name: r.name }) : r.name}</Text>
                <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: r.count >= ch.goal ? c.accentSoftInk : c.ink }}>{r.count}/{ch.goal}{r.count >= ch.goal ? ' 🎉' : ''}</Text>
              </View>
              <Bar value={r.count} goal={ch.goal} height={6} />
            </View>
          </View>
        ))}
      </View>
    </Card>
  );
}

/** After logging: the new count. */
export function ChallengeLogged({ c: done }: { c: AppChallengeLogged }) {
  const { c } = useTheme();
  const { t } = useI18n();
  return (
    <Card tone="accent">
      <Text style={{ fontFamily: fonts.display, fontSize: 30, color: c.accentSoftInk }}>{t('{n} of {goal}', { n: done.count, goal: done.goal })}</Text>
      <P style={{ color: c.accentSoftInk }}>{done.count >= done.goal ? t('All {goal} done! Olga has a gift for you.', { goal: done.goal })
        : !done.counted ? t("An extra this week: well done. It doesn't add to the count.")
        : done.weekDone ? t('Week done! See you Sunday.') : t('Counted for the challenge. Keep going!')}</P>
    </Card>
  );
}

import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { AppIntake, IntakeQuestion } from '@workspace/api-zod';
import { track } from '@/lib/activity';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fonts, useTheme } from '@/lib/theme';
import { Button, ErrorNote, Loading, P, Screen, Small } from '@/components/ui';
import { useI18n } from '@/lib/i18n';

type Key = 'equipment' | 'days' | 'goals' | 'careful';
const STEPS: Key[] = ['equipment', 'days', 'goals', 'careful'];

/**
 * First run (decision 0014): four short questions, one per screen, then Today. No tests here: benchmark tests come in
 * the first weeks of the program. Opens again from Profile to change the answers.
 */
export default function Intake() {
  const { me, refresh } = useAuth();
  const { c } = useTheme();
  // The coach's questions: the standard ones have a Russian line; ones the coach rewrote show as written.
  const { t } = useI18n();
  const router = useRouter();
  const [data, setData] = useState<AppIntake | null>(null);
  const [step, setStep] = useState(0);
  const [pick, setPick] = useState<Record<Key, string[]>>({ equipment: [], days: [], goals: [], careful: [] });
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const first = !!me?.needsIntake;

  useEffect(() => {
    api.intake().then((d) => {
      setData(d);
      const a = d.answers;
      if (a && !a.skipped) {
        setPick({ equipment: a.equipment, days: a.days ? [String(a.days)] : [], goals: a.goals, careful: a.careful });
        setNote(a.note);
      }
    }).catch((e) => setError((e as Error).message));
  }, []);

  // The question on screen, never the answer (decision 0074).
  const at = data ? STEPS[step]! : null;
  const [form] = useState(first ? 'first questions' : 'questions again');
  useEffect(() => { if (at) track('form', { form, step: at }); }, [at, form]);

  if (!data) return error ? <Screen><ErrorNote message={error} /></Screen> : <Loading />;
  const key = STEPS[step]!;
  const q = data.questions[key] as IntakeQuestion;
  const multi = key !== 'days';
  const max = key === 'goals' ? (q.max ?? 3) : 99;
  const chosen = pick[key];
  const toggle = (id: string) => setPick((p) => {
    const cur = p[key];
    if (!multi) return { ...p, [key]: [id] };
    if (cur.includes(id)) return { ...p, [key]: cur.filter((x) => x !== id) };
    // "Nothing yet" / "Nothing, all good" stand alone.
    if (id === 'none') return { ...p, [key]: ['none'] };
    const next = cur.filter((x) => x !== 'none');
    return next.length >= max ? p : { ...p, [key]: [...next, id] };
  });

  const finish = async (skip = false) => {
    setBusy(true); setError(null);
    try {
      await api.saveIntake(skip ? { skip: true } : { equipment: pick.equipment, days: pick.days[0] ? Number(pick.days[0]) : null, goals: pick.goals, careful: pick.careful, note });
      track('form', { form, step: skip ? 'skipped' : 'done' });
      await refresh();
      if (first) router.replace('/'); else router.back();
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  const last = step === STEPS.length - 1;

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', gap: 6 }} accessibilityLabel={t('Question {n} of {total}', { n: step + 1, total: STEPS.length })}>
          {STEPS.map((s, i) => <View key={s} style={{ width: i === step ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: i <= step ? c.accent : c.sand }} />)}
        </View>
        {first ? (
          <Pressable accessibilityRole="button" onPress={() => void finish(true)} disabled={busy} style={{ minHeight: 40, justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: c.mute }}>{t('Skip for now')}</Text>
          </Pressable>
        ) : null}
      </View>
      {first && step === 0 ? <P mute>{t('Four quick questions so Olga can set up your workouts. You can change the answers any time in Profile.')}</P> : null}
      <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 28, lineHeight: 34, color: c.ink }}>{t(q.title)}</Text>
      {q.help ? <Small style={{ fontSize: 15 }}>{t(q.help)}</Small> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {q.options.map((o) => {
          const on = chosen.includes(o.id);
          return (
            <Pressable key={o.id} accessibilityRole={multi ? 'checkbox' : 'radio'} accessibilityState={{ checked: on }} onPress={() => toggle(o.id)}
              style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 999, borderWidth: 1.5, borderColor: on ? c.teal : c.line, backgroundColor: on ? c.tealSoft : c.card }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: on ? c.tealInk : c.ink }}>{on ? '✓ ' : ''}{t(o.label)}</Text>
            </Pressable>
          );
        })}
      </View>
      {key === 'goals' ? <Small>{t('{n} of {max} picked', { n: chosen.length, max })}</Small> : null}
      {key === 'careful' ? (
        <TextInput value={note} onChangeText={setNote} multiline maxLength={1000} placeholder={t("Anything else? An old injury, a surgery, a doctor's advice…")} placeholderTextColor={c.mute}
          accessibilityLabel={t('Anything else we should know')}
          style={{ minHeight: 90, borderWidth: 1, borderColor: c.line, borderRadius: 12, padding: 12, fontFamily: fonts.body, fontSize: 16, color: c.ink, backgroundColor: c.card, textAlignVertical: 'top' }} />
      ) : null}
      {error ? <ErrorNote message={error} /> : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {step > 0 ? <Button title={t('Back')} kind="quiet" onPress={() => setStep(step - 1)} style={{ flex: 1 }} /> : null}
        <Button title={last ? (first ? t("Let's start") : t('Save')) : t('Next')} busy={busy} onPress={() => (last ? void finish() : setStep(step + 1))} style={{ flex: 2 }} />
      </View>
    </Screen>
  );
}

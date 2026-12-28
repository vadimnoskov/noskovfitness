/**
 * Food Assistant (decisions 0057, 0060 and 0063): the card on Today, the start they do by
 * themselves, "Your week", and the screens for when it isn't running. The Food tab itself is the same as for everyone.
 */
import { cardAction, useCardShown } from '@/lib/activity';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { AppFoodTest, AppFoodTestStep, AppJournal, AppWeek } from '@workspace/api-zod';
import { api, localDate } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fonts, useTheme } from '@/lib/theme';
import { useI18n } from '@/lib/i18n';
import { Button, Card, ErrorNote, Field, H2, P, Seg, Small } from '@/components/ui';
import { Link, TextBox } from '@/components/journal/entry';
import { Check, timeZone } from '@/components/journal/start';

export type Goal = 'lose' | 'stay' | 'gain';
const GOALS: { value: Goal; label: string }[] = [{ value: 'lose', label: 'Lose body fat slowly' }, { value: 'stay', label: 'Stay as I am' }, { value: 'gain', label: 'Gain slowly' }];
/** "Olga and Vadim": who reads it, in one place. */
export function useReaders() {
  const { t } = useI18n();
  return (r: string[]) => (r.length > 1 ? t('{a} and {b}', { a: r[0]!, b: r[1]! }) : r[0] ?? '');
}

/** One step (not now, pause), then the tabs and the card follow what the server says. */
function useStep() {
  const { refresh } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const step = async (action: AppFoodTestStep['action'], then?: (j: AppJournal) => void) => {
    setBusy(action); setError(null);
    try { const j = await api.journalTest({ date: localDate(), action }); then?.(j); if (action === 'not_now') await refresh(); return true; }
    catch (e) { setError((e as Error).message); return false; } finally { setBusy(null); }
  };
  return { step, busy, error };
}

/** On Today while Food Assistant is there and not started. "Not now" closes the card; the Food tab stays. */
export function FoodOfferCard() {
  const { t } = useI18n();
  const router = useRouter();
  const { step, busy, error } = useStep();
  useCardShown('food', true);
  return (
    <Card tone="teal">
      <H2>{t('Your personal food assistant is here')}</H2>
      <P>{t('Tell it what you ate, or send a photo. It keeps the record and shows your balance in colors.')}</P>
      <P>{t('It is new and free while we test it. You find it any time under Food.')}</P>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title={t('Take a look')} style={{ flex: 1 }} disabled={!!busy} onPress={() => { cardAction('food', 'open'); router.push('/journal'); }} />
        <Button title={t('Not now')} kind="quiet" style={{ flex: 1 }} busy={busy === 'not_now'} disabled={!!busy} onPress={() => { cardAction('food', 'not now'); void step('not_now'); }} />
      </View>
      {error ? <ErrorNote message={error} /> : null}
    </Card>
  );
}

/** Goals one under the other: the Russian words are long. */
export function GoalChoice({ value, canLose, onChange }: { value: Goal | null; canLose: boolean; onChange: (g: Goal) => void }) {
  const { c } = useTheme();
  const { t } = useI18n();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('Your goal')} style={{ gap: 8 }}>
      {GOALS.filter((g) => canLose || g.value !== 'lose').map((g) => {
        const on = g.value === value;
        return (
          <Pressable key={g.value} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange(g.value)}
            style={{ minHeight: 48, borderRadius: 12, borderWidth: 2, borderColor: on ? c.teal : c.line, backgroundColor: on ? c.tealSoft : c.card, justifyContent: 'center', paddingHorizontal: 14 }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: on ? c.tealInk : c.ink }}>{t(g.label)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Optional, and without a date. The server checks it. */
export function GoalWeight({ goal, unit, value, onChange }: { goal: Goal | null; unit: string; value: string; onChange: (v: string) => void }) {
  const { t } = useI18n();
  if (goal !== 'lose' && goal !== 'gain') return null;
  return (
    <View style={{ gap: 6 }}>
      <Field label={t('Goal weight, {unit} (optional)', { unit })} value={value} onChangeText={onChange} keyboardType="decimal-pad" inputMode="decimal" maxLength={6} />
      <Small>{t('No deadline. When you reach it, the goal becomes "Stay as I am".')}</Small>
    </View>
  );
}

const HEALTH = [
  { key: 'diabetes', q: 'Do you have diabetes?' },
  { key: 'insulin', q: 'Do you take insulin or pills?' },
  { key: 'pregnant', q: 'Are you pregnant or breastfeeding?' },
  { key: 'eatingDisorder', q: 'Have you ever had an eating disorder?' },
  { key: 'kidney', q: 'Do you have kidney disease?' },
] as const;
type Key = (typeof HEALTH)[number]['key'];
export const num = (s: string) => (s.trim() ? Number(s.replace(',', '.')) : NaN);

/** Before anything else, and only when the birth date doesn't already say it (decision 0065). */
export function AgeQuestion({ onlyAge, onDone }: { onlyAge: boolean; onDone: (j: AppJournal) => void }) {
  const { t } = useI18n();
  const { step, busy, error } = useStep();
  return (
    <Card>
      <H2>{t('Are you 18 or older?')}</H2>
      <P>{onlyAge ? t('One question before you go on: Food Assistant is for adults. Everything you wrote is still here.') : t('Food Assistant is for adults, so we ask this first.')}</P>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title={t('Yes')} kind="quiet" style={{ flex: 1 }} busy={busy === 'adult'} disabled={!!busy} onPress={() => void step('adult', onDone)} />
        <Button title={t('No')} kind="quiet" style={{ flex: 1 }} busy={busy === 'under18'} disabled={!!busy} onPress={() => void step('under18', onDone)} />
      </View>
      {error ? <ErrorNote message={error} /> : null}
    </Card>
  );
}

export function GroupStart({ coach, test, onDone }: { coach: string; test: AppFoodTest; onDone: (j: AppJournal) => void }) {
  const { me } = useAuth();
  const { t, lang } = useI18n();
  const readers = useReaders();
  const router = useRouter();
  const { step, busy: stepping, error: stepError } = useStep();
  const units = me?.user.units ?? 'lb';
  const [goal, setGoal] = useState<Goal | null>(null);
  const [inCm, setInCm] = useState(units === 'kg' || lang === 'ru');
  const [cm, setCm] = useState(''), [ft, setFt] = useState(''), [inches, setInches] = useState(''), [weight, setWeight] = useState('');
  const [answers, setAnswers] = useState<Partial<Record<Key, boolean>>>({});
  const [goalWeight, setGoalWeight] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const heightCm = inCm ? num(cm) : (num(ft) * 12 + (inches.trim() ? num(inches) : 0)) * 2.54, w = num(weight);
  const tall = heightCm >= 120 && heightCm <= 230, heavy = units === 'kg' ? w >= 30 && w <= 320 : w >= 66 && w <= 700;
  // The server decides; here it only keeps the choice from being offered.
  const bmi = tall && heavy ? (units === 'kg' ? w : w * 0.45359237) / (heightCm / 100) ** 2 : null, tooLow = bmi !== null && bmi < test.loseMinBmi, low = bmi !== null && bmi < test.lowBmi;
  useEffect(() => { if (tooLow) setGoal((g) => (g === 'lose' ? null : g)); }, [tooLow]);
  const asked = HEALTH.filter((h) => h.key !== 'insulin' || answers.diabetes);
  // A yes to one of these ends here in any case, so nothing else has to be filled in.
  const notYet = !!(answers.pregnant || answers.eatingDisorder || answers.kidney);
  const ready = agree && asked.every((h) => answers[h.key] !== undefined) && (notYet || (!!goal && tall && heavy));
  const go = async () => {
    setBusy(true); setError(null);
    try {
      onDone(await api.journalTestStart({ date: localDate(), agree, timeZone: timeZone(), goal: goal ?? 'stay', heightCm: tall ? Math.round(heightCm * 10) / 10 : 0, weight: heavy ? w : 0, goalWeight: goalWeight.trim() && !(low && goal === 'lose') ? num(goalWeight) : null,
        pregnant: !!answers.pregnant, eatingDisorder: !!answers.eatingDisorder, kidney: !!answers.kidney, diabetes: !!answers.diabetes, insulin: !!answers.diabetes && !!answers.insulin }));
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <>
      <Card>
        <H2>{t('Your goal')}</H2>
        <GoalChoice value={goal} canLose={!tooLow} onChange={setGoal} />
        <Small>{tooLow ? t('"Lose body fat slowly" is not offered here, because your weight is very low for your height.') : low && goal === 'lose' ? t('Your weight is already low for your height, so there is no need to eat less. Strength workouts and protein are what bring body fat down.') : t('You can change it later.')}</Small>
        {low && goal === 'lose' ? null : <GoalWeight goal={goal} unit={units} value={goalWeight} onChange={setGoalWeight} />}
      </Card>
      <Card>
        <H2>{t('About you')}</H2>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          {inCm ? <Field label={t('Height, cm')} value={cm} onChangeText={setCm} keyboardType="decimal-pad" inputMode="decimal" maxLength={5} />
            : <><Field label={t('Height, feet')} value={ft} onChangeText={setFt} keyboardType="number-pad" inputMode="numeric" maxLength={1} /><Field label={t('Inches')} value={inches} onChangeText={setInches} keyboardType="decimal-pad" inputMode="decimal" maxLength={4} /></>}
          <Field label={t('Weight now, {unit}', { unit: units })} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" inputMode="decimal" maxLength={6} />
        </View>
        <Link title={inCm ? t('Height in feet and inches') : t('Height in centimeters')} onPress={() => setInCm(!inCm)} />
        {asked.map((h) => (
          <View key={h.key} style={{ gap: 6 }}>
            <P>{t(h.q)}</P>
            <Seg<string> label={t(h.q)} value={answers[h.key] === undefined ? null : answers[h.key] ? 'yes' : 'no'} onChange={(v) => setAnswers((a) => ({ ...a, [h.key]: v === 'yes' }))}
              options={[{ value: 'no', label: t('No') }, { value: 'yes', label: h.key === 'insulin' ? t('Yes or not sure') : t('Yes') }]} />
          </View>
        ))}
        <Small>{t('An allergy, or something you never eat? Just write it in your journal, and we will remember it.')}</Small>
      </Card>
      <Card>
        <Check on={agree} onChange={setAgree} label={test.readers.length > 1 ? t('I agree that {readers} read what I add here, and that Claude by Anthropic processes it.', { readers: readers(test.readers) }) : t('I agree that {reader} reads what I add here, and that Claude by Anthropic processes it.', { reader: readers(test.readers) })} />
        <P>{t('If something in your entries worries us, {coach} will contact you personally.', { coach })}</P>
        <P>{t('Please write about food, and keep it friendly. After rude or inappropriate messages {coach} can switch the assistant off.', { coach })}</P>
        <Button title={t('Start')} disabled={!ready || !!stepping} busy={busy} onPress={() => void go()} />
        {!ready ? <Small>{t('Choose a goal, answer the questions and tick the box to start.')}</Small> : null}
        {error || stepError ? <ErrorNote message={(error ?? stepError)!} /> : null}
        <Small>{t('AI can be wrong, and this is not medical advice. You can stop and delete everything at any time.')}</Small>
        <Link title={t('Not now')} tone="mute" onPress={() => void step('not_now').then((ok) => { if (ok) router.navigate('/'); })} />
      </Card>
    </>
  );
}

/** Everything that isn't "on": what is going on, and the way forward. */
export function GroupState({ data, onChange }: { data: AppJournal; onChange: (j: AppJournal) => void }) {
  const { t } = useI18n();
  const { step, busy, error } = useStep();
  const coach = data.coachName;
  if (data.state === 'waiting') return (
    <Card tone="teal">
      <H2>{t('First a short talk with {coach}', { coach })}</H2>
      {data.test?.insulin ? <P>{t('When food changes, the dose sometimes has to change too, and your doctor decides that. Tell your doctor you are starting.')}</P> : null}
      <P>{t('{coach} gets in touch with you and opens the journal.', { coach })}</P>
    </Card>
  );
  if (data.state === 'closed') return (
    <Card>
      <H2>{data.test?.under18 ? t('Food Assistant is for adults 18 and older') : t('This version is not for you yet')}</H2>
      <P>{data.test?.under18 ? `${t('Your workouts stay the same.')}${data.agreedBefore ? ` ${t('What you wrote is kept.')}` : ''}` : t('Here it matters that a person who knows you is close by. Talk to your doctor, and ask {coach} about private coaching. The challenge and the workouts stay.', { coach })}</P>
      <Button title={t('Got it')} busy={busy === 'not_now'} disabled={!!busy} onPress={() => void step('not_now')} />
      <Link title={t('I answered by mistake')} tone="mute" onPress={() => void step('again', onChange)} />
      {error ? <ErrorNote message={error} /> : null}
    </Card>
  );
  if (data.state === 'paused') return (
    <Card tone="teal">
      <H2>{t('Food is on pause')}</H2>
      <P>{t('Everything you wrote is still here. Come back when you like.')}</P>
      <Button title={t('Continue')} busy={!!busy} onPress={() => void step('resume', onChange)} />
      {error ? <ErrorNote message={error} /> : null}
    </Card>
  );
  if (data.state === 'ended') return (
    <Card tone="teal">
      <H2>{t('Food has ended for now')}</H2>
      <P>{t('Thank you for taking part! What you wrote is kept. If you want to go on, write to {coach}.', { coach })}</P>
    </Card>
  );
  return null;
}

export function PauseButton({ onChange }: { onChange: (j: AppJournal) => void }) {
  const { t } = useI18n();
  const { step, busy, error } = useStep();
  return <>{error ? <ErrorNote message={error} /> : null}<Button title={t('Pause')} kind="quiet" busy={!!busy} onPress={() => void step('pause', onChange)} /></>;
}

/** Every Monday: what went well, what we noticed and why it matters, two ideas to choose from, and one question back. */
export function WeekCard({ w, coach, onAnswer }: { w: AppWeek; coach: string; onAnswer: (a: { idea?: 'yes' | 'second' | 'no'; avoid?: string; blocker?: string; close?: boolean }) => Promise<void> }) {
  const { t } = useI18n();
  const { c } = useTheme();
  const [text, setText] = useState(''), [avoid, setAvoid] = useState(''), [told, setTold] = useState(false);
  const [busy, setBusy] = useState(false);
  const say = async (a: Parameters<typeof onAnswer>[0]) => { setBusy(true); try { await onAnswer(a); return true; } catch { return false; /* the screen shows it */ } finally { setBusy(false); } };
  const part = (title: string, body: string) => <View style={{ gap: 2 }}><Text style={{ fontFamily: fonts.bold, fontSize: 14, color: c.teal }}>{title}</Text><P>{body}</P></View>;
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}><H2>{t('Your week')}</H2></View><Link title={t('Hide')} tone="mute" onPress={() => void say({ close: true })} /></View>
      {w.support ? <P>{w.support}</P> : null}
      {w.well ? part(t('What went well'), w.well) : null}
      {w.standsOut ? part(t('What we noticed'), w.standsOut) : null}
      {w.why ? part(t('Why it matters'), w.why) : null}
      {w.ideas.length ? (
        <View style={{ gap: 8 }}>
          {w.ideaReply === 'no' ? null : <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: c.ink }}>{w.ideaReply ? t('Your choice') : w.ideas.length > 1 ? t('Pick one to try this week') : t('One thing to try')}</Text>}
          {w.ideas.map((idea, n) => {
            const reply = n ? 'second' as const : 'yes' as const, on = w.ideaReply === reply;
            if (w.ideaReply && !on) return null;
            return (
              <Pressable key={reply} accessibilityRole="button" accessibilityState={{ selected: on, disabled: busy || on }} disabled={busy || on} onPress={() => void say({ idea: reply })}
                style={{ minHeight: 52, borderRadius: 14, borderWidth: 2, borderColor: on ? c.teal : c.line, backgroundColor: on ? c.tealSoft : c.card, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 10 }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, color: on ? c.tealInk : c.ink }}>{idea}</Text>
              </Pressable>
            );
          })}
          {w.ideaReply === null ? <Button title={t('Neither this week')} kind="quiet" disabled={busy} onPress={() => void say({ idea: 'no' })} /> : null}
          {w.ideaReply && w.ideaReply !== 'no' ? <Small style={{ fontSize: 14 }}>{t('Good luck with it. In a few days we ask how it went.')}</Small> : null}
          {w.ideaReply === 'no' ? (told ? <Small style={{ fontSize: 14 }}>{t('Thank you, we will remember it.')}</Small> : (
            <>
              <Small style={{ fontSize: 14 }}>{t('Okay, nothing changes. If there was something you never eat, tell us and we will not suggest it again.')}</Small>
              <Field label={t('I never eat (optional)')} value={avoid} onChangeText={setAvoid} maxLength={120} />
              {avoid.trim() ? <Button title={t('Send')} kind="quiet" busy={busy} onPress={() => void say({ avoid }).then((ok) => { if (ok) setTold(true); })} /> : null}
            </>
          )) : null}
        </View>
      ) : null}
      {w.support ? null : w.blocker === null ? (
        <View style={{ gap: 8 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: c.ink }}>{t('What got in your way this week?')}</Text>
          <TextBox value={text} onChange={setText} label={t('What got in your way this week?')} placeholder={t('One line is enough')} lines={1} />
          <Button title={t('Send')} kind="quiet" busy={busy} disabled={!text.trim()} onPress={() => void say({ blocker: text })} />
        </View>
      ) : <Small style={{ fontSize: 14 }}>{t('Thank you, {coach} will read it.', { coach })}</Small>}
    </Card>
  );
}

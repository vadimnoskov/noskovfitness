import { useCallback, useEffect, useState } from 'react';
import { Redirect } from 'expo-router';
import type { AppJournal } from '@workspace/api-zod';
import { api, localDate } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { forgetAll, useLive } from '@/lib/live';
import { GoalChoice, GoalWeight, GroupState, PauseButton, num } from '@/components/journal/group';
import { BalanceColors } from '@/components/journal/balance';
import { Button, Card, ErrorNote, Field, H2, Loading, P, Screen, Seg, Small } from '@/components/ui';

/** The client's own choices for the Food journal: numbers, the evening email, and deleting all of it. */
export default function JournalSettings() {
  const { me } = useAuth();
  const { t } = useI18n();
  const [data, setData] = useState<AppJournal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [goalWeight, setGoalWeight] = useState(''), [avoid, setAvoid] = useState('');
  const savedWeight = data?.test?.goalWeight ?? null, savedAvoid = data?.test?.avoid ?? '';
  useEffect(() => setGoalWeight(savedWeight === null ? '' : String(savedWeight)), [savedWeight, data?.test?.goal]);
  useEffect(() => setAvoid(savedAvoid), [savedAvoid]);
  const load = useCallback(async () => { try { setData(await api.journal(localDate())); setError(null); } catch (e) { setError((e as Error).message); } }, []);
  useLive(load);
  const save = async (f: () => Promise<AppJournal>) => { setError(null); setBusy(true); try { setData(await f()); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  if (me && !me.features.journal) return <Redirect href="/" />;
  if (!data) return error ? <Screen><ErrorNote message={error} onRetry={() => void load()} /></Screen> : <Loading />;
  const n = data.numbers, date = localDate(), yesNo = [{ value: 'on', label: t('On') }, { value: 'off', label: t('Off') }];
  const hour = new Date(2026, 0, 1, data.checkIns.hour).toLocaleTimeString(undefined, { hour: 'numeric' });
  return (
    <Screen>
      {error ? <ErrorNote message={error} /> : null}
      {data.test && ['paused', 'ended', 'waiting'].includes(data.state) ? <GroupState data={data} onChange={setData} /> : null}
      {data.state === 'on' ? (
        <>
          {data.test ? (
            <Card>
              <H2>{t('Your goal')}</H2>
              <GoalChoice value={data.test.goal} canLose={data.test.canLose} onChange={(goal) => void save(() => api.journalChoice({ date, goal }))} />
              {!data.test.canLose ? <Small>{t('"Lose body fat slowly" is not offered here, because your weight is very low for your height.')}</Small> : data.test.lowWeight && data.test.goal === 'lose' ? <Small>{t('Your weight is already low for your height, so there is no need to eat less. Strength workouts and protein are what bring body fat down.')}</Small> : null}
              {data.test.lowWeight && data.test.goal === 'lose' ? null : <GoalWeight goal={data.test.goal} unit={data.weight.unit} value={goalWeight} onChange={setGoalWeight} />}
              {(goalWeight.trim() ? num(goalWeight) : null) !== savedWeight && data.test.goal !== 'stay' ? <Button title={t('Save')} kind="quiet" busy={busy} disabled={!!goalWeight.trim() && !(num(goalWeight) > 0)} onPress={() => void save(() => api.journalChoice({ date, goalWeight: goalWeight.trim() ? num(goalWeight) : null }))} /> : null}
            </Card>
          ) : null}
          {data.test ? (
            <Card>
              <H2>{t('What I never eat')}</H2>
              <P>{t('Allergies too. We keep it in mind and never suggest it.')}</P>
              <Field label={t('For example: pork, nuts')} value={avoid} onChangeText={setAvoid} maxLength={300} />
              {avoid.trim() !== savedAvoid ? <Button title={t('Save')} kind="quiet" busy={busy} onPress={() => void save(() => api.journalChoice({ date, avoid }))} /> : null}
            </Card>
          ) : null}
          <Card>
            <H2>{t('Protein and fiber')}</H2>
            <P>{t('Show an estimate of protein and fiber under what you write. Never a target.')}</P>
            {n.canChoose ? <Seg<string> label={t('Protein and fiber')} value={n.choice ? 'on' : 'off'} options={yesNo} onChange={(v) => void save(() => api.journalChoice({ date, numbers: v === 'on' }))} />
              : <Small>{n.firstWeek ? t('The first week has no numbers on purpose. After that you can choose.') : t('{coach} keeps this setting for you. Ask if you want it changed.', { coach: data.coachName })}</Small>}
          </Card>
          {data.balance ? (
            <Card>
              <H2>{t('Colors of your balance')}</H2>
              <Seg<'green' | 'cream'> label={t('Colors of your balance')} value={data.balance.colors} options={[{ value: 'green', label: t('Green middle') }, { value: 'cream', label: t('Cream middle') }]} onChange={(graphColors) => void save(() => api.journalChoice({ date, graphColors }))} />
              <BalanceColors colors={data.balance.colors} />
            </Card>
          ) : null}
          {data.checkIns.offered ? (
            <Card>
              <H2>{t('Evening reminder')}</H2>
              <P>{t('One short email around {hour}, only on days when you wrote nothing.', { hour })}</P>
              <Seg<string> label={t('Evening reminder')} value={data.checkIns.on ? 'on' : 'off'} options={yesNo} onChange={(v) => void save(() => api.journalChoice({ date, checkIns: v === 'on' }))} />
            </Card>
          ) : null}
          {data.test ? (
            <>
              <Card>
                <H2>{t('Your week')}</H2>
                <P>{t('Every Monday morning: what went well, what we noticed, and two ideas to choose from.')}</P>
                <Seg<string> label={t('Your week')} value={data.test.week ? 'on' : 'off'} options={yesNo} onChange={(v) => void save(() => api.journalChoice({ date, week: v === 'on' }))} />
              </Card>
              <Card>
                <H2>{t('Take a break')}</H2>
                <P>{t('No emails and no replies until you come back. Everything you wrote is kept.')}</P>
                <PauseButton onChange={setData} />
              </Card>
            </>
          ) : null}
        </>
      ) : null}
      {data.state === 'on' ? (
        <Card>
          <H2>{t('What you can ask')}</H2>
          <P>{t('Write what you ate, or ask about food, cooking and eating around your workouts.')}</P>
          <P>{t('The assistant does not answer other questions. If a message is off topic, rude or inappropriate, {coach} sees it, may write to you, and can switch the assistant off if it goes on.', { coach: data.coachName })}</P>
          <Small>{t('AI can be wrong, and this is not medical advice.')}</Small>
        </Card>
      ) : null}
      <Card>
        <H2>{t('Delete my journal')}</H2>
        <P>{t("Removes every entry, photo, weight and note for good, for {coach} too. Your account and workouts stay. It can't be undone.", { coach: data.coachName })}</P>
        <Field label={t('Type DELETE to confirm')} value={confirm} onChangeText={setConfirm} autoCapitalize="characters" autoCorrect={false} />
        <Button title={t('Delete my journal')} kind="quiet" busy={busy} disabled={confirm.trim().toUpperCase() !== 'DELETE'}
          onPress={() => void save(async () => { const j = await api.journalErase(date, confirm); forgetAll(); setConfirm(''); return j; })} />
        {data.state === 'start' ? <Small>{t('Nothing is saved here now.')}</Small> : null}
      </Card>
    </Screen>
  );
}

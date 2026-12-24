/**
 * The first screen of the Food journal (decision 0055): who reads it, that Claude helps, what it isn't, and the few
 * health questions that decide how careful it is. Nothing is saved or sent before the client agrees here.
 */
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { AppJournal } from '@workspace/api-zod';
import { api } from '@/lib/api';
import { fonts, useTheme } from '@/lib/theme';
import { useI18n } from '@/lib/i18n';
import { Button, Card, ErrorNote, Field, H2, P, Seg, Small } from '@/components/ui';

export const timeZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York'; } catch { return 'America/New_York'; } };

export function Check({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => onChange(!on)} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, minHeight: 44, paddingVertical: 8 }}>
      <View style={{ width: 26, height: 26, borderRadius: 7, borderWidth: 2, borderColor: c.teal, backgroundColor: on ? c.tealBtn : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {on ? <Text style={{ color: '#FFFFFF', fontFamily: fonts.bold, fontSize: 16, lineHeight: 19 }}>✓</Text> : null}
      </View>
      <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 16, lineHeight: 23, color: c.ink }}>{label}</Text>
    </Pressable>
  );
}

const HEALTH = [
  { key: 'pregnant', q: 'Are you pregnant or breastfeeding?' },
  { key: 'eatingDisorder', q: 'Have you ever had an eating disorder?' },
  { key: 'diabetes', q: 'Do you have diabetes, or take medicine for blood sugar or appetite?' },
  { key: 'kidney', q: 'Do you have kidney disease?' },
] as const;
type Key = (typeof HEALTH)[number]['key'];

export function JournalStart({ coach, again, date, onDone }: { coach: string; again: boolean; date: string; onDone: (j: AppJournal) => void }) {
  const { t } = useI18n();
  const [answers, setAnswers] = useState<Partial<Record<Key, boolean>>>({});
  const [allergies, setAllergies] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = agree && HEALTH.every((h) => answers[h.key] !== undefined);
  const go = async () => {
    setBusy(true); setError(null);
    try {
      onDone(await api.journalStart({ date, agree, timeZone: timeZone(), allergies, pregnant: !!answers.pregnant, eatingDisorder: !!answers.eatingDisorder, diabetes: !!answers.diabetes, kidney: !!answers.kidney }));
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <>
      {again ? <Card tone="teal"><H2>{t('This page has changed')}</H2><P>{t('Please read it and agree once more. New: it now says that Claude also gets your weight. Everything you wrote is still here.')}</P></Card> : null}
      <Card>
        <H2>{t('Your personal food assistant')}</H2>
        <P>{t('Tell it what you ate, or send a photo. It keeps the record for you and {coach}.', { coach })}</P>
        <P>{t('No weighing food, no counting, no calorie goal.')}</P>
      </Card>
      <Card>
        <H2>{t('Good to know')}</H2>
        <P>{t('{coach} is the only coach who can read what you write here. Your pod never sees it.', { coach })}</P>
        <P>{t('Your entries and photos are read by Claude, an AI made by Anthropic, which makes its best estimate of what you ate and writes the short replies. It gets your entries, your weight, your answers below, your age and sex, your goals and notes from {coach}, but not your name or email.', { coach })}</P>
        <P>{t('AI can be wrong. This is not medical advice, and nobody watches it around the clock. In an emergency call 911.')}</P>
        <P>{t('You can stop at any time and delete everything you wrote.')}</P>
      </Card>
      <Card>
        <H2>{t('A few questions, so we stay careful')}</H2>
        {HEALTH.map((h) => (
          <View key={h.key} style={{ gap: 6 }}>
            <P>{t(h.q)}</P>
            <Seg<string> label={t(h.q)} value={answers[h.key] === undefined ? null : answers[h.key] ? 'yes' : 'no'} onChange={(v) => setAnswers((a) => ({ ...a, [h.key]: v === 'yes' }))}
              options={[{ value: 'no', label: t('No') }, { value: 'yes', label: t('Yes') }]} />
          </View>
        ))}
        <Field label={t('Allergies, or food you never eat (optional)')} value={allergies} onChangeText={setAllergies} maxLength={300} />
        <Small>{t('{coach} sees these answers too.', { coach })}</Small>
      </Card>
      <Card>
        <Check on={agree} onChange={setAgree} label={t('I agree that {coach} reads what I add here and that Claude by Anthropic processes my entries, photos, weight and answers.', { coach })} />
        <Button title={t('Start')} disabled={!ready} busy={busy} onPress={() => void go()} />
        {!ready ? <Small>{t('Answer the four questions and tick the box to start.')}</Small> : null}
        {error ? <ErrorNote message={error} /> : null}
      </Card>
    </>
  );
}

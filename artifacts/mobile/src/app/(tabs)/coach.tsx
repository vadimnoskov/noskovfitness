import { useCallback, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import type { AppCoachThread } from '@workspace/api-zod';
import { useLive } from '@/lib/live';
import { api } from '@/lib/api';
import { clearCoachUnread } from '@/lib/pod-unread';
import { fonts, useTheme } from '@/lib/theme';
import { ErrorNote, Screen, Small } from '@/components/ui';
import { useI18n } from '@/lib/i18n';

const when = (iso: string, locale: string) => {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  return today ? d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' }) + ' · ' + d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
};
const STARTERS = ['Swap a movement', 'I only have 10 min', 'Which dumbbells?', 'Something hurts'];

/**
 * Ask Coach (decision log 2026-12-12): questions go to Olga and Vadim, who answer from the console. Human answers only
 * for now; AI-drafted answers, checked by them before you see them, come later.
 */
export default function Coach() {
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const [data, setData] = useState<AppCoachThread | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try { setData(await api.coach()); clearCoachUnread(); } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }, []);
  useLive(load);

  const send = async () => {
    const body = draft.trim();
    if (!body) return;
    setSending(true); setError(null);
    try { const m = await api.askCoach(body); setDraft(''); setData((d) => d ? { ...d, messages: [...d.messages, m], waiting: true } : d); }
    catch (e) { setError((e as Error).message); } finally { setSending(false); }
  };

  return (
    <Screen busy={loading && !data} onRefresh={load}>
      <View>
        <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 28, lineHeight: 34, color: c.ink }}>{t('Ask Coach')}</Text>
        <Small style={{ fontSize: 14 }}>{t('Olga or Vadim answer, usually within a few hours.')}</Small>
      </View>
      {error ? <ErrorNote message={error} onRetry={load} /> : null}

      {data && !data.messages.length ? (
        <View style={{ backgroundColor: c.tealSoft, borderRadius: 16, padding: 14 }}>
          <Text style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: c.tealInk }}>{t("Ask about today's workout, a movement you want to swap, a sore spot, or how much weight to use.")}</Text>
        </View>
      ) : null}

      <View style={{ gap: 8 }}>
        {data?.messages.map((m) => (
          <View key={m.id} style={{ alignSelf: m.fromCoach ? 'flex-start' : 'flex-end', maxWidth: '86%', gap: 3 }}>
            <View style={{ backgroundColor: m.fromCoach ? c.card : c.tealBtn, borderWidth: m.fromCoach ? 1 : 0, borderColor: c.line, borderRadius: 18,
              borderBottomLeftRadius: m.fromCoach ? 6 : 18, borderBottomRightRadius: m.fromCoach ? 18 : 6, paddingHorizontal: 14, paddingVertical: 10 }}>
              <Text selectable style={{ fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: m.fromCoach ? c.ink : '#FFFFFF' }}>{m.body}</Text>
            </View>
            <Small style={{ fontSize: 12, alignSelf: m.fromCoach ? 'flex-start' : 'flex-end' }}>{m.fromCoach ? `${m.author.name} · ` : ''}{when(m.createdAt, locale)}</Small>
          </View>
        ))}
        {data?.waiting ? (
          <View style={{ alignSelf: 'flex-end', backgroundColor: c.sand, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, maxWidth: '86%' }}>
            <Text style={{ fontFamily: fonts.body, fontSize: 14, color: c.mute }}>{t('Olga or Vadim will answer here. Pull down to check.')}</Text>
          </View>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {STARTERS.map((en) => t(en)).map((s) => (
          <Pressable key={s} accessibilityRole="button" onPress={() => setDraft(draft ? `${draft} ${s}` : `${s}: `)}
            style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: 999, justifyContent: 'center', backgroundColor: c.sand }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: c.ink }}>{s}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
        <TextInput value={draft} onChangeText={setDraft} placeholder={t('Ask about today, a sore spot, weights...')} placeholderTextColor={c.mute} accessibilityLabel={t('Your question')} multiline maxLength={2000}
          style={{ flex: 1, fontFamily: fonts.body, fontSize: 16, color: c.ink, backgroundColor: c.card, borderWidth: 1.5, borderColor: c.line, borderRadius: 12, minHeight: 48, paddingHorizontal: 12, paddingVertical: 12 }} />
        <Pressable accessibilityRole="button" onPress={send} disabled={sending || !draft.trim()}
          style={{ backgroundColor: c.tealBtn, borderRadius: 12, minHeight: 48, paddingHorizontal: 16, justifyContent: 'center', opacity: sending || !draft.trim() ? 0.5 : 1 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: '#FFFFFF' }}>{t('Send')}</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

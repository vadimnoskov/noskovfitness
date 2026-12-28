/**
 * First and last name (decision 0072). Profile: change both. Today: people who signed up before we asked for a last name
 * are asked for it once; "Not now" closes the card on this phone, and Profile still has it.
 */
import { cardAction, useCardShown } from '@/lib/activity';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { forgetAll } from '@/lib/live';
import { useI18n } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';
import { Button, Card, Field, H2, Small } from '@/components/ui';

const KEY = 'nf.lastNameAsked';

function useSaveName() {
  const { refresh } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (first: string, last: string) => {
    setBusy(true); setError(null);
    // The pod and the challenge board show names too, so what this phone kept of them is fetched again.
    try { await api.setName(first, last); forgetAll(); await refresh(); return true; }
    catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); }
  };
  return { busy, error, save };
}

export function NameCard() {
  const { me } = useAuth();
  const { c } = useTheme();
  const { t } = useI18n();
  const name = me?.user.name ?? '';
  const [first, setFirst] = useState(name.split(' ')[0] ?? '');
  const [last, setLast] = useState(name.split(' ').slice(1).join(' '));
  const { busy, error, save } = useSaveName();
  const changed = `${first.trim()} ${last.trim()}`.trim() !== name;
  return (
    <Card>
      <H2>{t('Your name')}</H2>
      <Field label={t('First name')} value={first} onChangeText={setFirst} autoCapitalize="words" autoComplete="given-name" textContentType="givenName" maxLength={30} />
      <Field label={t('Last name')} value={last} onChangeText={setLast} autoCapitalize="words" autoComplete="family-name" textContentType="familyName" maxLength={29} />
      <Small>{t('Your coaches and your pod see your name.')}</Small>
      {error ? <Small style={{ color: c.danger }}>{error}</Small> : null}
      {changed ? <Button kind="teal" title={t('Save')} busy={busy} disabled={first.trim().length < 2 || !last.trim()} onPress={() => void save(first, last)} /> : null}
    </Card>
  );
}

export function LastNameCard() {
  const { me } = useAuth();
  const { c } = useTheme();
  const { t } = useI18n();
  const [asked, setAsked] = useState(true);
  const [last, setLast] = useState('');
  const { busy, error, save } = useSaveName();
  useEffect(() => { void AsyncStorage.getItem(KEY).then((v) => setAsked(!!v)).catch(() => undefined); }, []);
  const name = me?.user.name ?? '';
  const show = !asked && !!name && !name.includes(' ') && me?.membership.state !== 'family';
  useCardShown('last name', show);
  if (!show) return null;
  const notNow = () => { cardAction('last name', 'not now'); setAsked(true); void AsyncStorage.setItem(KEY, '1').catch(() => undefined); };
  return (
    <Card>
      <H2>{t("What's your last name?")}</H2>
      <Small>{t('So Olga knows who is who. Your coaches and your pod see it.')}</Small>
      <Field label={t('Last name')} value={last} onChangeText={setLast} autoCapitalize="words" autoComplete="family-name" textContentType="familyName" maxLength={29} />
      {error ? <Small style={{ color: c.danger }}>{error}</Small> : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button kind="teal" title={t('Save')} style={{ flex: 1 }} busy={busy} disabled={!last.trim()} onPress={() => { cardAction('last name', 'save'); void save(name, last); }} />
        <Button kind="quiet" title={t('Not now')} style={{ flex: 1 }} onPress={notNow} />
      </View>
    </Card>
  );
}

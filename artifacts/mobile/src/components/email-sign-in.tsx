import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { markJustJoined } from '@/lib/invite-prompt';
import { saveToken } from '@/lib/storage';
import { Linking, Platform } from 'react-native';
import { track } from '@/lib/activity';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fonts, useTheme } from '@/lib/theme';
import { Button, Field, P, Seg, Small } from '@/components/ui';
import { useI18n } from '@/lib/i18n';

/**
 * Email, then a 6-digit code (decision 0033). Someone new (only with an invite) also gives a first and last name, a mobile phone
 * (decision 0048) and which standard weights
 * to show (women's or men's Rx).
 */
export function EmailSignIn({ invite }: { invite?: string }) {
  const { signInWithToken } = useAuth();
  const { c } = useTheme();
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<{ isNew: boolean; devCode?: string } | null>(null);
  const [again, setAgain] = useState(false);
  const [code, setCode] = useState('');
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [phone, setPhone] = useState('');
  const [sex, setSex] = useState<'female' | 'male' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Which step someone reached (decision 0074), never what they typed.
  const form = invite ? 'signup' : 'signin';
  const step = !sent ? 'email' : sent.isNew ? 'name and code' : 'code';
  useEffect(() => { track('form', { form, step }); }, [form, step]);

  const send = async () => {
    const more = !!sent;
    setBusy(true); setError(null); setAgain(false);
    try { setSent(await api.emailCode({ email: email.trim(), ...(invite ? { invite } : {}) })); setCode(''); setAgain(more); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const check = async () => {
    setBusy(true); setError(null); setAgain(false);
    try {
      const s = await api.emailLogin({ email: email.trim(), code, ...(invite ? { invite } : {}), ...(sent?.isNew ? { name: `${first.trim()} ${last.trim()}`, phone: phone.trim(), sex: sex ?? 'female' } : {}) });
      track('form', { form, step: s.checkoutUrl ? 'to card page' : 'done' });
      // Someone new from an invite link: show "Invite a friend" once after they're in.
      if (invite && sent?.isNew) await markJustJoined().catch(() => undefined);
      // Joined through a challenge: card details on Stripe's page next (free until the challenge's trial date), then
      // back to /app/welcome. In a browser, keep the sign-in and go straight there.
      if (s.checkoutUrl && Platform.OS === 'web' && typeof window !== 'undefined') {
        await saveToken(s.token);
        window.location.assign(s.checkoutUrl);
        return;
      }
      // The group link (decision 0048): no card, so straight into the app (first-run questions, then Today). The app
      // icon is offered after the first workout instead (decision 0049).
      if (invite && s.noCard && Platform.OS === 'web' && typeof window !== 'undefined') {
        await saveToken(s.token);
        window.location.assign('/app/');
        return;
      }
      await signInWithToken(s.token);
      if (s.checkoutUrl) await Linking.openURL(s.checkoutUrl).catch(() => undefined);
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };

  if (!sent) {
    return (
      <View style={{ gap: 12 }}>
        <Field label={t('Email')} value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" returnKeyType="go" onSubmitEditing={send} />
        {error ? <P style={{ color: c.danger }}>{error}</P> : null}
        <Button title={t('Email me a code')} onPress={send} busy={busy} disabled={!/.+@.+\..+/.test(email.trim())} />
      </View>
    );
  }
  const ready = code.replace(/\D/g, '').length === 6 && (!sent.isNew || (first.trim().length >= 2 && last.trim().length >= 1 && phone.replace(/\D/g, '').length >= 8 && !!sex));
  return (
    <View style={{ gap: 12 }}>
      <P>{t('We sent a 6-digit code to')} <Text style={{ fontFamily: fonts.bold }}>{email.trim()}</Text>. {t('It works for 10 minutes.')}</P>
      {sent.devCode ? <Small>{t('Test server, email not set up: the code is {code}', { code: sent.devCode })}</Small> : null}
      {sent.isNew ? (
        <>
          <Field label={t('First name')} value={first} onChangeText={setFirst} autoCapitalize="words" autoComplete="given-name" textContentType="givenName" maxLength={30} />
          <View style={{ gap: 6 }}>
            <Field label={t('Last name')} value={last} onChangeText={setLast} autoCapitalize="words" autoComplete="family-name" textContentType="familyName" maxLength={29} />
            <Small>{t('Your coaches and your pod see your name.')}</Small>
          </View>
          <View style={{ gap: 6 }}>
            <Field label={t('Mobile phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="561-555-0123" />
            <Small>{t('So Olga can reach you. Only your coaches see it.')}</Small>
          </View>
          <View style={{ gap: 6 }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: c.ink }}>{t('Standard weights to show')}</Text>
            <Seg<'female' | 'male'> label={t('Standard weights')} value={sex} onChange={setSex} options={[{ value: 'female', label: t("Women's") }, { value: 'male', label: t("Men's") }]} />
            <Small>{t('Workouts list a standard weight (for example 15 lb for women, 25 lb for men). You can always go lighter.')}</Small>
          </View>
        </>
      ) : null}
      <Field label={t('Code')} value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" returnKeyType="go" onSubmitEditing={() => ready && void check()} />
      {error ? <P style={{ color: c.danger }}>{error}</P> : again ? <P style={{ color: c.teal }}>{t('We sent a new code. Check your email.')}</P> : null}
      <Button title={sent.isNew ? t('Create my account') : t('Sign in')} onPress={check} busy={busy} disabled={!ready} />
      <View style={{ flexDirection: 'row', gap: 18 }}>
        <Pressable accessibilityRole="button" onPress={send} disabled={busy} style={{ minHeight: 40, justifyContent: 'center' }}><Text style={{ fontFamily: fonts.bold, color: c.teal }}>{t('Send a new code')}</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => { setSent(null); setError(null); setAgain(false); }} style={{ minHeight: 40, justifyContent: 'center' }}><Text style={{ fontFamily: fonts.bold, color: c.mute }}>{t('Use another email')}</Text></Pressable>
      </View>
    </View>
  );
}

import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, Text, View } from 'react-native';
import { useAuth } from '@/lib/auth';
import { fonts, useTheme } from '@/lib/theme';
import { Button, Card, Field, H1, P, Screen } from '@/components/ui';
import { EmailSignIn } from '@/components/email-sign-in';
import { useI18n } from '@/lib/i18n';

/** Sign in with an email code (decision 0033); the family and coaches can still use name and password. */
export default function Login() {
  const { signIn } = useAuth();
  const { c } = useTheme();
  const { t, lang, setLang } = useI18n();
  const [withPassword, setWithPassword] = useState(false);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setBusy(true); setError(null);
    try { await signIn(name, password); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={{ height: 40 }} />
        <H1>Noskov Fitness</H1>
        <P mute>{withPassword ? t('Sign in with your first name and the password you use on the web app.') : t("Enter your email and we'll send you a code. No password to remember.")}</P>
        <Card>
          {withPassword ? (
            <>
              <Field label={t('First name')} value={name} onChangeText={setName} autoCapitalize="words" autoComplete="username" textContentType="username" returnKeyType="next" />
              <Field label={t('Password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" returnKeyType="go" onSubmitEditing={go} />
              {error ? <P style={{ color: c.danger }}>{error}</P> : null}
              <Button title={t('Sign in')} onPress={go} busy={busy} disabled={!name.trim() || !password} />
            </>
          ) : <EmailSignIn />}
        </Card>
        <Pressable accessibilityRole="button" onPress={() => { setWithPassword(!withPassword); setError(null); }} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'center' }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: c.teal }}>{withPassword ? t('Sign in with an email code instead') : t('Sign in with name and password')}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setLang(lang === 'ru' ? 'en' : 'ru')} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'center' }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: c.mute }}>{lang === 'ru' ? 'English' : 'Русский'}</Text>
        </Pressable>
      </Screen>
    </KeyboardAvoidingView>
  );
}
